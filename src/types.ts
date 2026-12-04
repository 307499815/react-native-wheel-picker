import type {ReactNode} from 'react';
import type {ColorValue, StyleProp, TextProps, TextStyle, ViewStyle} from 'react-native';

export type WheelValue = string | number;

export interface WheelItem<T extends WheelValue = WheelValue> {
  value: T;
  label: string;
}

export interface WheelSelection<T extends WheelValue = WheelValue> {
  value: T;
  index: number;
  item: WheelItem<T>;
}

export interface WheelRenderItemInfo<T extends WheelValue = WheelValue> {
  item: WheelItem<T>;
  /** Index in the original data, including in loop mode. */
  index: number;
  selected: boolean;
  itemHeight: number;
  /** Resolved selected/unselected text style for a custom text component. */
  textStyle: StyleProp<TextStyle>;
}

export interface WheelPickerRef<T extends WheelValue = WheelValue> {
  /** Stop on the nearest row and deliver onValueChange. Resolves after delivery; returns no value. */
  settle(): Promise<void>;
}

export interface WheelPickerProps<T extends WheelValue = WheelValue> {
  data: readonly WheelItem<T>[];
  /** Controlled value, including programmatic updates after mount. Callback echoes preserve inertia. */
  value?: T;
  /** Initial uncontrolled value; later changes do not reposition the picker. */
  defaultValue?: T;
  /** Emitted once selection is stable after release; momentum end corrects only a different value. */
  onValueChange?: (value: T, index: number) => void;
  /** Preview only: emitted when the nearest row changes, including during inertia. */
  onValueChanging?: (value: T, index: number) => void;
  loop?: boolean;
  enabled?: boolean;
  width?: number | `${number}%`;
  /** Omit to size from itemHeight * visibleItemCount. */
  height?: number;
  itemHeight?: number;
  visibleItemCount?: number;
  style?: StyleProp<ViewStyle>;
  /** Common text style, applied to both states before their state-specific overrides. */
  itemTextStyle?: StyleProp<TextStyle>;
  unselectedItemTextStyle?: StyleProp<TextStyle>;
  selectedItemTextStyle?: StyleProp<TextStyle>;
  textProps?: Omit<TextProps, 'children' | 'style' | 'numberOfLines'>;
  renderItem?: (info: WheelRenderItemInfo<T>) => ReactNode;
  /** UI-thread selection: renderItem draws the normal layer, this draws the selected layer. Only one is visible. */
  renderSelectedItem?: (info: WheelRenderItemInfo<T>) => ReactNode;
  showIndicator?: boolean;
  indicatorColor?: ColorValue;
  indicatorThickness?: number;
  indicatorStyle?: StyleProp<ViewStyle>;
  /** Forwarded to FlatList.decelerationRate; defaults to 0.992 on Android, 0.9985 otherwise for a longer coast. */
  deceleration?: 'normal' | 'fast' | number;
  /** Forwarded to FlatList; false preserves native multi-item momentum. */
  disableIntervalMomentum?: boolean;
  initialNumToRender?: number;
  maxToRenderPerBatch?: number;
  windowSize?: number;
  updateCellsBatchingPeriod?: number;
  accessibilityLabel?: string;
  testID?: string;
}
