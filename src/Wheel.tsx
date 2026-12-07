import React, {forwardRef, memo, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {FlatList, Platform, Pressable, StyleSheet, Text, View} from 'react-native';
import type {AccessibilityActionEvent, ListRenderItemInfo, StyleProp, TextStyle} from 'react-native';
import Animated, {runOnJS, runOnUI, scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useFrameCallback, useSharedValue} from 'react-native-reanimated';
import type {SharedValue} from 'react-native-reanimated';
import type {WheelItem, WheelPickerProps, WheelPickerRef, WheelValue} from './types';

interface WheelProps<T extends WheelValue> extends WheelPickerProps<T> {
  dataKey: string;
  itemHeight: number;
  height: number;
  selectedIndex: number;
  onSelection: (item: WheelItem<T>, index: number) => void;
  onChange: (item: WheelItem<T>, index: number) => void;
}

interface PendingSelection {
  id: number;
  promise: Promise<void>;
  resolve: () => void;
  reject: (reason: Error) => void;
}

function dataIndex(index: number, count: number) {
  'worklet';
  return count ? ((index % count) + count) % count : 0;
}

function rowIndex(y: number, itemHeight: number, total: number) {
  'worklet';
  return Math.max(0, Math.min(total - 1, Math.round(y / itemHeight)));
}

const SCROLL_IDLE_MS = 150;
const MOMENTUM_IDLE_MS = 500;
const SELECTION_STABLE_MS = 48;
const ALIGNMENT_TOLERANCE = 2; // React Native scroll offsets are in dp.
const ALIGNMENT_TIMEOUT_MS = 800;
const DEFAULT_DECELERATION = Platform.OS === 'android' ? 0.992 : 0.9985;
const keyExtractor = (index: number) => String(index);

function Wheel<T extends WheelValue>(props: WheelProps<T>, ref: React.ForwardedRef<WheelPickerRef<T>>) {
  const {data, dataKey, itemHeight, height, selectedIndex, enabled = true} = props;
  const count = data.length;
  const loop = Boolean(props.loop && count > 1);
  const interactive = enabled && count > 1;
  // Virtual indices, not duplicated business items. Native views are still limited by FlatList's window.
  const cycles = loop ? Math.max(5, Math.ceil(1000 / count) | 1) : 1;
  const total = count * cycles;
  const middle = loop ? Math.floor(cycles / 2) * count : 0;
  const initialIndex = useRef(middle + selectedIndex).current;
  const padding = (height - itemHeight) / 2;
  const initialFirstIndex = useRef(Math.max(0, initialIndex - Math.ceil(padding / itemHeight))).current;
  const initialContentOffset = useRef({x: 0, y: initialIndex * itemHeight}).current;
  const initialPositioned = useRef(false);
  const indices = useMemo(() => Array.from({length: total}, (_, index) => index), [total]);
  const list = useAnimatedRef<FlatList<number>>();
  const offset = useSharedValue(initialIndex * itemHeight);
  const nearest = useDerivedValue(() => rowIndex(offset.value, itemHeight, total), [total, itemHeight]);
  const ready = useSharedValue(false);
  const moving = useSharedValue(false);
  const momentum = useSharedValue(false);
  const dragging = useSharedValue(false);
  const touching = useSharedValue(false);
  const blocked = useSharedValue(false);
  const lastScrollTime = useSharedValue(0);
  const revision = useSharedValue(0);
  const distance = useSharedValue(0);
  const speed = useSharedValue(0);
  const stableIndex = useSharedValue(-1);
  const stableSince = useSharedValue(0);
  const stableDistance = useSharedValue(0);
  const publishedIndex = useSharedValue(selectedIndex);
  const commandedIndex = useSharedValue(-1);
  const interaction = useSharedValue(0);
  const completed = useSharedValue(false);
  const alignmentTarget = useSharedValue(-1);
  const alignmentDeadline = useSharedValue(0);
  const [currentIndex, setCurrentIndex] = useState(selectedIndex);
  const revisionRef = useRef(0);
  const mounted = useRef(true);
  const pending = useRef<PendingSelection | null>(null);
  const nextRequest = useRef(0);
  const lastNotified = useRef(data[selectedIndex]?.value);
  // Only the latest notification can be acknowledged. Older values are external overrides.
  const selectionEcho = useRef<T>();
  const configuration = useRef({dataKey, loop, itemHeight});
  const hasPreview = Boolean(props.onValueChanging);
  const callbacks = useRef(props);
  useLayoutEffect(() => {
    // Web applies contentOffset after layout; position the initial window before paint.
    if (Platform.OS === 'web') list.current?.scrollToOffset({offset: initialContentOffset.y, animated: false});
  }, [list, initialContentOffset]);
  useLayoutEffect(() => {
    callbacks.current = props;
  });

  const normalStyle = useMemo(() => [styles.text, props.itemTextStyle, props.unselectedItemTextStyle], [props.itemTextStyle, props.unselectedItemTextStyle]);
  const selectedStyle = useMemo(() => [styles.text, styles.selectedText, props.itemTextStyle, props.selectedItemTextStyle], [props.itemTextStyle, props.selectedItemTextStyle]);

  const publishSelection = useCallback((logicalIndex: number, eventRevision: number, requestId = 0) => {
    if (!mounted.current) return;
    const request = pending.current;
    if (requestId && request?.id !== requestId) return;
    if (!requestId && request) return;
    if (eventRevision !== revisionRef.current) {
      if (requestId && request?.id === requestId) {
        pending.current = null;
        request.reject(new Error('WheelPicker: value changed while finishing selection.'));
      }
      return;
    }
    const index = dataIndex(logicalIndex, callbacks.current.data.length);
    const item = callbacks.current.data[index];
    setCurrentIndex(index);
    // Remember physical selection even when an equal value suppresses the public callback.
    if (item) {
      selectionEcho.current = item.value;
      callbacks.current.onSelection(item, index);
    }
    if (requestId && request?.id === requestId) {
      pending.current = null;
      try {
        if (item) {
          lastNotified.current = item.value;
          callbacks.current.onChange(item, index);
        }
        request.resolve();
      } catch (error) {
        request.reject(error instanceof Error ? error : new Error(String(error)));
      }
      return;
    }
    if (item && lastNotified.current !== item.value) {
      lastNotified.current = item.value;
      callbacks.current.onChange(item, index);
    }
  }, []);

  const previewSelection = useCallback((logicalIndex: number, eventRevision: number) => {
    if (!mounted.current || eventRevision !== revisionRef.current) return;
    const index = dataIndex(logicalIndex, callbacks.current.data.length);
    const item = callbacks.current.data[index];
    if (item) {
      selectionEcho.current = item.value;
      callbacks.current.onValueChanging?.(item.value, index);
    }
  }, []);

  // Reanimated 3's web scrollTo expects a ScrollView ref; FlatList exposes scrollToOffset instead.
  const scrollOnWeb = useCallback((y: number, animated: boolean) => {
    list.current?.scrollToOffset({offset: y, animated});
  }, [list]);
  const moveTo = useCallback((y: number, animated: boolean) => {
    'worklet';
    if (!ready.value) return;
    if (Platform.OS === 'web') {
      runOnJS(scrollOnWeb)(y, animated);
    } else {
      scrollTo(list, 0, y, animated);
    }
  }, [list, ready, scrollOnWeb]);

  const beginInteraction = useCallback(() => {
    'worklet';
    interaction.value += 1;
    completed.value = false;
    alignmentTarget.value = -1;
  }, [interaction, completed, alignmentTarget]);

  const rebaseAfterAlignment = useCallback((logicalIndex: number) => {
    'worklet';
    if (loop && (logicalIndex < count || logicalIndex >= total - count)) {
      const next = (middle + dataIndex(logicalIndex, count)) * itemHeight;
      offset.value = next;
      moveTo(next, false);
    }
  }, [loop, count, total, middle, itemHeight, offset, moveTo]);

  const alignSelection = useCallback((logicalIndex: number, eventRevision: number, session: number) => {
    'worklet';
    if (revision.value !== eventRevision || interaction.value !== session || !completed.value || touching.value || dragging.value || blocked.value) return;
    const y = logicalIndex * itemHeight;
    if (Math.abs(offset.value - y) <= ALIGNMENT_TOLERANCE) {
      rebaseAfterAlignment(logicalIndex);
      return;
    }
    // One animated correction per selection; its events never select another value.
    alignmentTarget.value = logicalIndex;
    alignmentDeadline.value = 0;
  }, [revision, interaction, completed, touching, dragging, blocked, itemHeight, offset, alignmentTarget, alignmentDeadline, rebaseAfterAlignment]);

  const publishThenAlign = useCallback((logicalIndex: number, eventRevision: number, session: number) => {
    if (!mounted.current || interaction.value !== session) return;
    try {
      publishSelection(logicalIndex, eventRevision);
    } finally {
      // Deliver the JS callback before starting the visual correction on the UI thread.
      if (mounted.current) runOnUI(alignSelection)(logicalIndex, eventRevision, session);
    }
  }, [publishSelection, alignSelection, interaction]);

  const finishScroll = useCallback(() => {
    'worklet';
    if (!moving.value || dragging.value || touching.value || blocked.value || completed.value) return;
    const logicalIndex = rowIndex(offset.value, itemHeight, total);
    moving.value = false;
    momentum.value = false;
    completed.value = true;
    publishedIndex.value = dataIndex(logicalIndex, count);
    runOnJS(publishThenAlign)(logicalIndex, revision.value, interaction.value);
  }, [moving, momentum, dragging, touching, blocked, completed, itemHeight, offset, total, count, publishedIndex, publishThenAlign, revision, interaction]);

  useAnimatedReaction(
    () => nearest.value,
    (index, previous) => {
      if (hasPreview && index !== previous && moving.value && !blocked.value) {
        runOnJS(previewSelection)(index, revision.value);
      }
    },
    [hasPreview, previewSelection],
  );

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: event => {
      const y = event.contentOffset.y;
      const now = Date.now();
      const elapsed = now - lastScrollTime.value;
      if (elapsed > 0) speed.value = Math.abs(y - offset.value) * 1000 / elapsed;
      lastScrollTime.value = now;
      if (blocked.value) {
        if (Math.abs(y - offset.value) > 0.5) moveTo(offset.value, false);
        return;
      }
      if (Platform.OS === 'web' && ready.value && !completed.value && Math.abs(y - offset.value) > 0.5) moving.value = true;
      distance.value += Math.abs(y - offset.value);
      offset.value = y;
    },
    onBeginDrag: () => {
      beginInteraction();
      blocked.value = false;
      momentum.value = false;
      dragging.value = true;
      moving.value = true;
      stableIndex.value = -1;
      commandedIndex.value = -1;
    },
    onEndDrag: event => {
      dragging.value = false;
      if (!blocked.value) {
        distance.value += Math.abs(event.contentOffset.y - offset.value);
        offset.value = event.contentOffset.y;
      }
      lastScrollTime.value = Date.now();
    },
    onMomentumBegin: () => {
      if (!blocked.value && !completed.value) {
        momentum.value = true;
        moving.value = true;
      }
    },
    onMomentumEnd: event => {
      if (blocked.value || dragging.value || touching.value) return;
      if (completed.value) return;
      if (commandedIndex.value >= 0 && rowIndex(event.contentOffset.y, itemHeight, total) !== commandedIndex.value) return;
      offset.value = event.contentOffset.y;
      momentum.value = false;
      finishScroll();
    },
  }, [finishScroll, moveTo, beginInteraction]);

  // Android/Harmony may omit end events for animated scrollTo. Detect idle on the UI thread,
  // without sending every scroll frame through JS or using JS to drive the native list.
  useFrameCallback(useCallback(frame => {
    'worklet';
    if (alignmentTarget.value >= 0 && !dragging.value && !touching.value && !blocked.value) {
      const now = Date.now();
      const idle = now - lastScrollTime.value >= SCROLL_IDLE_MS;
      const target = alignmentTarget.value;
      const y = target * itemHeight;
      if (!alignmentDeadline.value) {
        // An end event alone is insufficient on OEM ROMs. Let native snapping finish first.
        if (!idle) return;
        if (Math.abs(offset.value - y) > ALIGNMENT_TOLERANCE) {
          alignmentDeadline.value = now + ALIGNMENT_TIMEOUT_MS;
          lastScrollTime.value = now;
          moveTo(y, true);
          return;
        }
      } else if (!idle && now < alignmentDeadline.value) {
        return;
      }
      alignmentTarget.value = -1;
      // Bound the fallback: at most one final non-animated command, never a retry loop.
      if (Math.abs(offset.value - y) > ALIGNMENT_TOLERANCE) moveTo(y, false);
      rebaseAfterAlignment(target);
      return;
    }
    if (!ready.value || !moving.value || dragging.value || touching.value || blocked.value) {
      stableIndex.value = -1;
      return;
    }
    const logicalIndex = rowIndex(offset.value, itemHeight, total);
    const idleMs = Date.now() - lastScrollTime.value;
    const lowSpeed = speed.value <= itemHeight * 2 || idleMs >= SCROLL_IDLE_MS;
    const nearCenter = Math.abs(offset.value - logicalIndex * itemHeight) <= Math.min(1, itemHeight * 0.025);
    const atTarget = commandedIndex.value < 0 || commandedIndex.value === logicalIndex;
    // A displacement window measures low speed on every platform, including when native
    // onScroll omits velocity. Accumulated travel also catches direction changes between frames.
    const maxTravel = Math.max(0.25, itemHeight * 0.01);
    if (!nearCenter || !atTarget || !lowSpeed || (frame.timeSincePreviousFrame !== null && frame.timeSincePreviousFrame > 64)) {
      stableIndex.value = -1;
    } else if (stableIndex.value !== logicalIndex || distance.value - stableDistance.value > maxTravel) {
      stableIndex.value = logicalIndex;
      stableSince.value = frame.timestamp;
      stableDistance.value = distance.value;
    } else if (frame.timestamp - stableSince.value >= SELECTION_STABLE_MS) {
      const index = dataIndex(logicalIndex, count);
      if (index !== publishedIndex.value) {
        publishedIndex.value = index;
        runOnJS(publishSelection)(logicalIndex, revision.value);
      }
    }
    const idleLimit = momentum.value ? MOMENTUM_IDLE_MS : SCROLL_IDLE_MS;
    if (moving.value && !dragging.value && !touching.value && idleMs >= idleLimit) {
      finishScroll();
    }
  }, [ready, moving, momentum, dragging, touching, blocked, stableIndex, stableSince, stableDistance, distance, speed, commandedIndex, offset, itemHeight, total, count, publishedIndex, publishSelection, revision, lastScrollTime, finishScroll, alignmentTarget, alignmentDeadline, moveTo, rebaseAfterAlignment]));

  useLayoutEffect(() => {
    const selectedValue = data[selectedIndex]?.value;
    const previous = configuration.current;
    const dataChanged = previous.dataKey !== dataKey || previous.loop !== loop || previous.itemHeight !== itemHeight;
    configuration.current = {dataKey, loop, itemHeight};
    if (!dataChanged && selectedValue !== undefined && selectionEcho.current === selectedValue) {
      selectionEcho.current = undefined;
      return;
    }
    lastNotified.current = selectedValue;
    selectionEcho.current = undefined;
    const nextRevision = ++revisionRef.current;
    if (pending.current) {
      pending.current.reject(new Error('WheelPicker: value or data changed while finishing selection.'));
      pending.current = null;
    }
    setCurrentIndex(selectedIndex);
    runOnUI((index: number, commandRevision: number, rebase: boolean) => {
      'worklet';
      beginInteraction();
      completed.value = true;
      revision.value = commandRevision;
      const current = rowIndex(offset.value, itemHeight, total);
      let target = index;
      if (loop) target = rebase ? middle + index : index + Math.round((current - index) / count) * count;
      blocked.value = true;
      dragging.value = false;
      moving.value = false;
      momentum.value = false;
      stableIndex.value = -1;
      commandedIndex.value = -1;
      publishedIndex.value = index;
      distance.value = 0;
      speed.value = 0;
      const y = Math.max(0, Math.min(total - 1, target)) * itemHeight;
      const needsMove = Math.abs(offset.value - y) > 0.01;
      offset.value = y;
      if (needsMove) moveTo(y, false);
    })(selectedIndex, nextRevision, dataChanged);
  }, [dataKey, selectedIndex, props.value, count, loop, total, middle, itemHeight, revision, offset, blocked, dragging, moving, momentum, stableIndex, commandedIndex, publishedIndex, distance, speed, moveTo, beginInteraction, completed]);

  const stopOnNearest = useCallback((requestId = 0) => {
    'worklet';
    beginInteraction();
    completed.value = true;
    blocked.value = true;
    moving.value = false;
    momentum.value = false;
    dragging.value = false;
    const target = rowIndex(offset.value, itemHeight, total);
    offset.value = target * itemHeight;
    moveTo(offset.value, false);
    runOnJS(publishSelection)(target, revision.value, requestId);
  }, [blocked, moving, momentum, dragging, offset, itemHeight, total, moveTo, publishSelection, revision, beginInteraction, completed]);

  useLayoutEffect(() => {
    if (!enabled) runOnUI(stopOnNearest)();
  }, [enabled, stopOnNearest]);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current?.reject(new Error('WheelPicker: selection interrupted by unmount or data change.'));
      pending.current = null;
    };
  }, []);

  useImperativeHandle(ref, () => ({
    settle() {
      if (pending.current) return pending.current.promise;
      if (!mounted.current) return Promise.reject(new Error('WheelPicker: picker is unmounted.'));
      if (count === 0) return Promise.resolve();
      const id = ++nextRequest.current;
      let resolve!: PendingSelection['resolve'];
      let reject!: PendingSelection['reject'];
      const promise = new Promise<void>((onResolve, onReject) => {
        resolve = onResolve;
        reject = onReject;
      });
      pending.current = {id, promise, resolve, reject};
      runOnUI(stopOnNearest)(id);
      return promise;
    },
  }), [count, stopOnNearest]);

  const onLayout = useCallback(() => {
    runOnUI(() => {
      'worklet';
      ready.value = true;
    })();
  }, [ready]);
  const onContentSizeChange = useCallback((width: number, contentHeight: number) => {
    if (initialPositioned.current || !count || width <= 0 || contentHeight <= 0 || !list.current) return;
    initialPositioned.current = true;
    if (moving.value || dragging.value || touching.value) return;
    // Older RN scrolls to initialScrollIndex even with contentOffset. Correct it in the
    // same content-size callback, after FlatList's own command. Never repeat after interaction.
    list.current.scrollToOffset({offset: offset.value, animated: false});
  }, [count, list, offset, moving, dragging, touching]);
  const onTouchStart = useCallback(() => {
    initialPositioned.current = true;
    runOnUI(beginInteraction)();
    touching.value = true;
    blocked.value = false;
    stableIndex.value = -1;
    commandedIndex.value = -1;
  }, [touching, blocked, stableIndex, commandedIndex, beginInteraction]);
  const onTouchEnd = useCallback(() => {
    touching.value = false;
  }, [touching]);
  const selectRow = useCallback((index: number) => {
    if (!interactive) return;
    initialPositioned.current = true;
    runOnUI((target: number) => {
      'worklet';
      beginInteraction();
      blocked.value = false;
      moving.value = true;
      momentum.value = false;
      stableIndex.value = -1;
      commandedIndex.value = target;
      lastScrollTime.value = Date.now();
      moveTo(target * itemHeight, true);
    })(index);
  }, [interactive, blocked, moving, momentum, stableIndex, commandedIndex, lastScrollTime, moveTo, itemHeight, beginInteraction]);
  const step = useCallback((direction: number) => {
    if (!interactive) return;
    initialPositioned.current = true;
    runOnUI((delta: number) => {
      'worklet';
      beginInteraction();
      blocked.value = false;
      moving.value = true;
      momentum.value = false;
      stableIndex.value = -1;
      const target = Math.max(0, Math.min(total - 1, rowIndex(offset.value, itemHeight, total) + delta));
      commandedIndex.value = target;
      lastScrollTime.value = Date.now();
      moveTo(target * itemHeight, true);
    })(direction);
  }, [interactive, blocked, moving, momentum, stableIndex, commandedIndex, lastScrollTime, moveTo, total, offset, itemHeight, beginInteraction]);
  const onAccessibilityAction = useCallback((event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === 'increment') step(1);
    else if (event.nativeEvent.actionName === 'decrement') step(-1);
  }, [step]);

  const renderRow = useCallback(({item: logicalIndex}: ListRenderItemInfo<number>) => {
    const index = dataIndex(logicalIndex, count);
    return <WheelRow item={data[index]} index={index} logicalIndex={logicalIndex} itemHeight={itemHeight}
      initialSelected={logicalIndex === initialIndex}
      nearest={nearest} normalStyle={normalStyle} selectedStyle={selectedStyle} textProps={props.textProps}
      renderItem={props.renderItem} renderSelectedItem={props.renderSelectedItem} enabled={interactive} onSelect={selectRow} />;
  }, [count, data, itemHeight, initialIndex, nearest, normalStyle, selectedStyle, props.textProps, props.renderItem, props.renderSelectedItem, interactive, selectRow]);
  const getItemLayout = useCallback((_: unknown, index: number) => ({length: itemHeight, offset: index * itemHeight, index}), [itemHeight]);
  const contentStyle = useMemo(() => ({paddingVertical: padding}), [padding]);
  const visibleCount = Math.ceil(height / itemHeight);
  const initialRenderCount = Math.max(Math.ceil(padding / itemHeight) * 2 + 1, props.initialNumToRender ?? visibleCount + 4);
  const indicatorThickness = props.indicatorThickness ?? 1;
  const webProps = Platform.OS === 'web' ? {
    role: 'spinbutton' as const,
    'aria-valuetext': data[currentIndex]?.label ?? '',
    'aria-valuemin': 0,
    'aria-valuemax': Math.max(0, count - 1),
    'aria-valuenow': currentIndex,
    onKeyDown: (event: {key: string; preventDefault(): void}) => {
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        step(event.key === 'ArrowUp' ? -1 : 1);
      }
    },
  } : {};
  const webListProps = Platform.OS === 'web' ? {onWheel: () => {
    initialPositioned.current = true;
    runOnUI(beginInteraction)();
    blocked.value = false;
    moving.value = true;
    stableIndex.value = -1;
    commandedIndex.value = -1;
    lastScrollTime.value = Date.now();
  }} : {};

  return <View {...webProps} testID={props.testID} style={[styles.wheel, {width: props.width ?? 120}, props.style, {height}]}
    accessible focusable={enabled} accessibilityRole="adjustable" accessibilityLabel={props.accessibilityLabel}
    accessibilityState={{disabled: !interactive}} accessibilityValue={{text: data[currentIndex]?.label ?? '', min: 0, max: Math.max(0, count - 1), now: currentIndex}}
    accessibilityActions={[{name: 'increment'}, {name: 'decrement'}]} onAccessibilityAction={onAccessibilityAction}>
    {props.showIndicator !== false && <View pointerEvents="none" style={[styles.indicator,
      {borderColor: props.indicatorColor ?? '#EAEFF5', borderTopWidth: indicatorThickness, borderBottomWidth: indicatorThickness},
      props.indicatorStyle, {top: (height - itemHeight) / 2, height: itemHeight}]} />}
    <Animated.FlatList {...webListProps} ref={list} data={indices} renderItem={renderRow} keyExtractor={keyExtractor}
      getItemLayout={getItemLayout} initialScrollIndex={total ? Math.min(initialFirstIndex, total - 1) : undefined}
      contentOffset={initialContentOffset} contentContainerStyle={contentStyle}
      style={styles.list} scrollEnabled={interactive} snapToInterval={itemHeight} snapToAlignment="start"
      decelerationRate={props.deceleration ?? DEFAULT_DECELERATION} disableIntervalMomentum={props.disableIntervalMomentum ?? false}
      showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} scrollsToTop={false}
      contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} nestedScrollEnabled
      initialNumToRender={initialRenderCount} maxToRenderPerBatch={props.maxToRenderPerBatch ?? visibleCount * 2}
      windowSize={props.windowSize ?? 5} updateCellsBatchingPeriod={props.updateCellsBatchingPeriod ?? 16}
      removeClippedSubviews={false} scrollEventThrottle={16} onScroll={scrollHandler} onLayout={onLayout}
      onContentSizeChange={onContentSizeChange}
      onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd} />
  </View>;
}

interface RowProps<T extends WheelValue> {
  item: WheelItem<T>;
  index: number;
  logicalIndex: number;
  initialSelected: boolean;
  itemHeight: number;
  nearest: SharedValue<number>;
  normalStyle: StyleProp<TextStyle>;
  selectedStyle: StyleProp<TextStyle>;
  textProps: WheelPickerProps<T>['textProps'];
  renderItem: WheelPickerProps<T>['renderItem'];
  renderSelectedItem: WheelPickerProps<T>['renderSelectedItem'];
  enabled: boolean;
  onSelect: (logicalIndex: number) => void;
}

function Row<T extends WheelValue>(props: RowProps<T>) {
  const {item, index, logicalIndex, itemHeight, nearest, normalStyle, selectedStyle, renderItem, renderSelectedItem} = props;
  const selected = useDerivedValue(() => nearest.value === logicalIndex, [logicalIndex]);
  const singleRenderer = Boolean(renderItem && !renderSelectedItem);
  const [isSelected, setSelected] = useState(props.initialSelected);
  useAnimatedReaction(() => singleRenderer && selected.value, (next, previous) => {
    if (singleRenderer && next !== previous) runOnJS(setSelected)(next);
  }, [singleRenderer]);
  const normalAppearance = useAnimatedStyle(() => ({opacity: selected.value ? 0 : 1}));
  const selectedAppearance = useAnimatedStyle(() => ({opacity: selected.value ? 1 : 0}));
  return <Pressable style={[styles.row, {height: itemHeight}]} disabled={!props.enabled} accessible={false} onPress={() => props.onSelect(logicalIndex)}>
    {singleRenderer && renderItem ? renderItem({item, index, selected: isSelected, itemHeight, textStyle: isSelected ? selectedStyle : normalStyle}) : <>
      <Animated.View style={[styles.textLayer, normalAppearance]}>
        {renderItem ? renderItem({item, index, selected: false, itemHeight, textStyle: normalStyle}) : <Text {...props.textProps} numberOfLines={1} style={[styles.defaultText, normalStyle]}>{item.label}</Text>}
      </Animated.View>
      <Animated.View style={[styles.textLayer, selectedAppearance]}>
        {renderSelectedItem ? renderSelectedItem({item, index, selected: true, itemHeight, textStyle: selectedStyle}) : <Text {...props.textProps} numberOfLines={1} style={[styles.defaultText, selectedStyle]}>{item.label}</Text>}
      </Animated.View>
    </>}
  </Pressable>;
}

const WheelRow = memo(Row) as typeof Row;
const styles = StyleSheet.create({
  wheel: {overflow: 'hidden', position: 'relative'},
  list: {width: '100%', height: '100%'},
  row: {alignItems: 'center', justifyContent: 'center'},
  textLayer: {...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6},
  text: {fontSize: 14, color: '#8691A7', fontWeight: 'normal', textAlign: 'center', includeFontPadding: false, maxWidth: '100%'},
  defaultText: {width: '100%'},
  selectedText: {fontSize: 16, color: '#3C485B', fontWeight: '500'},
  indicator: {position: 'absolute', left: 0, right: 0},
});

export default forwardRef(Wheel) as <T extends WheelValue>(props: WheelProps<T> & React.RefAttributes<WheelPickerRef<T>>) => React.ReactElement;
