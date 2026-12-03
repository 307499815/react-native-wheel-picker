import React, {forwardRef, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {StyleSheet, useWindowDimensions} from 'react-native';
import Wheel from './Wheel';
import type {WheelItem, WheelPickerProps, WheelPickerRef, WheelValue} from './types';

function WheelPicker<T extends WheelValue>(props: WheelPickerProps<T>, ref: React.ForwardedRef<WheelPickerRef<T>>) {
  const {data, value, defaultValue, loop = false, visibleItemCount = 5, textProps} = props;
  const [internalValue, setInternalValue] = useState(defaultValue ?? value ?? data[0]?.value);
  const previousIndex = useRef(0);
  const {fontScale} = useWindowDimensions();
  const normalStyle = StyleSheet.flatten([{fontSize: 18}, props.itemTextStyle, props.unselectedItemTextStyle]);
  const selectedStyle = StyleSheet.flatten([{fontSize: 20}, props.itemTextStyle, props.selectedItemTextStyle]);
  let textScale = textProps?.allowFontScaling === false ? 1 : fontScale;
  if (textProps?.maxFontSizeMultiplier && textProps.maxFontSizeMultiplier >= 1) {
    textScale = Math.min(textScale, textProps.maxFontSizeMultiplier);
  }
  const normalLineHeight = normalStyle.lineHeight ?? (normalStyle.fontSize ?? 18) * 1.4;
  const selectedLineHeight = selectedStyle.lineHeight ?? (selectedStyle.fontSize ?? 20) * 1.4;
  // A custom renderer owns its typography; the caller supplies a suitable itemHeight.
  const minimumHeight = props.renderItem ? 0 : Math.ceil(Math.max(normalLineHeight, selectedLineHeight) * textScale + 8);
  const itemHeight = Math.max(props.itemHeight ?? 40, minimumHeight);
  const height = props.height ?? itemHeight * visibleItemCount;

  if (props.itemHeight !== undefined && (!Number.isFinite(props.itemHeight) || props.itemHeight <= 0)) {
    throw new Error('WheelPicker: itemHeight must be a positive finite number.');
  }
  if (!Number.isInteger(visibleItemCount) || visibleItemCount < 1 || visibleItemCount % 2 === 0) {
    throw new Error('WheelPicker: visibleItemCount must be a positive odd integer.');
  }
  if (!Number.isFinite(itemHeight) || itemHeight <= 0 || !Number.isFinite(height) || height < itemHeight) {
    throw new Error('WheelPicker: height must be at least one positive, finite itemHeight.');
  }
  if (props.deceleration !== undefined && props.deceleration !== 'normal' && props.deceleration !== 'fast' && (!Number.isFinite(props.deceleration) || props.deceleration <= 0 || props.deceleration >= 1)) {
    throw new Error('WheelPicker: deceleration must be normal, fast, or a number greater than 0 and less than 1.');
  }
  if (props.indicatorThickness !== undefined && (!Number.isFinite(props.indicatorThickness) || props.indicatorThickness < 0)) {
    throw new Error('WheelPicker: indicatorThickness must be a finite non-negative number.');
  }

  const dataKey = useMemo(() => {
    const values = new Set<WheelValue>();
    for (const item of data) {
      if ((typeof item.value !== 'string' && typeof item.value !== 'number') || (typeof item.value === 'number' && !Number.isFinite(item.value))) {
        throw new Error('WheelPicker: values must be strings or finite numbers.');
      }
      if (values.has(item.value)) {
        throw new Error(`WheelPicker: duplicate value ${JSON.stringify(item.value)}.`);
      }
      values.add(item.value);
    }
    return JSON.stringify([...values]);
  }, [data]);

  const selectedValue = value === undefined ? internalValue : value;
  let selectedIndex = data.findIndex(item => item.value === selectedValue);
  const hasSelectedValue = selectedIndex >= 0;
  if (selectedIndex < 0) {
    selectedIndex = Math.max(0, Math.min(previousIndex.current, data.length - 1));
  }
  useLayoutEffect(() => {
    previousIndex.current = selectedIndex;
    if (value === undefined && !hasSelectedValue && data[selectedIndex]) {
      setInternalValue(data[selectedIndex].value);
    }
  }, [selectedIndex, value, hasSelectedValue, data]);

  function rememberSelection(item: WheelItem<T>, index: number) {
    previousIndex.current = index;
    if (value === undefined) setInternalValue(item.value);
  }

  function onChange(item: WheelItem<T>, index: number) {
    rememberSelection(item, index);
    props.onValueChange?.(item.value, index);
  }

  // Membership/order changes replace the motion surface atomically at its new value.
  // No old loop offset or animation is reused against a different data set.
  const surfaceKey = useMemo(() => JSON.stringify([loop, itemHeight, dataKey]), [loop, itemHeight, dataKey]);
  return (
    <Wheel
      {...props}
      key={surfaceKey}
      ref={ref}
      itemHeight={itemHeight}
      height={height}
      selectedIndex={selectedIndex}
      onChange={onChange}
    />
  );
}

export default forwardRef(WheelPicker) as <T extends WheelValue>(
  props: WheelPickerProps<T> & React.RefAttributes<WheelPickerRef<T>>,
) => React.ReactElement;
