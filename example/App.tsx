import React, {useRef, useState} from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import WheelPicker from '../src';
import type {WheelPickerRef, WheelRenderItemInfo} from '../src';

const numbers = (start: number, count: number, pad = false) =>
  Array.from({length: count}, (_, index) => {
    const value = start + index;
    return {value, label: pad ? String(value).padStart(2, '0') : String(value)};
  });
const years = numbers(1990, 71);
const months = numbers(1, 12, true);
const hours = numbers(0, 24, true);
const minutes = numbers(0, 60, true);
const longList = Array.from({length: 1000}, (_, index) => ({
  value: `entry-${index}`,
  label: `第 ${index + 1} 项 · Item ${index + 1}`,
}));
const options = [
  {value: 'before', label: '提前'},
  {value: 'after', label: '之后'},
  {value: 'every', label: '每隔'},
];

function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

// A custom label can use the resolved textStyle without coupling the picker to an app.
function renderCustomItem({item, textStyle}: WheelRenderItemInfo<string>) {
  return (
    <View style={styles.customItem}>
      <Text style={[textStyle, styles.customText]} numberOfLines={1}>
        {item.label}
      </Text>
      {item.value === 'every' && <Text style={styles.badge}>PRO</Text>}
    </View>
  );
}

export default function App() {
  const [date, setDate] = useState({year: 2024, month: 1, day: 31});
  const [time, setTime] = useState({hour: 23, minute: 58});
  const [relation, setRelation] = useState('before');
  const [longValue, setLongValue] = useState('entry-500');
  const [largeFont, setLargeFont] = useState(false);
  const [loop, setLoop] = useState(true);
  const [result, setResult] = useState('拖动任意滚轮，然后在滑动中点击确认。');
  const [busy, setBusy] = useState(false);
  const dateValue = useRef(date);
  const timeValue = useRef(time);
  const confirmingDate = useRef(false);
  const yearRef = useRef<WheelPickerRef<number>>(null);
  const monthRef = useRef<WheelPickerRef<number>>(null);
  const dayRef = useRef<WheelPickerRef<number>>(null);
  const hourRef = useRef<WheelPickerRef<number>>(null);
  const minuteRef = useRef<WheelPickerRef<number>>(null);
  const days = numbers(1, daysInMonth(date.year, date.month), true);
  const selectedStyle = largeFont ? styles.largeText : undefined;

  function changeDate(part: 'year' | 'month' | 'day', value: number) {
    const next = {...dateValue.current, [part]: value};
    next.day = Math.min(next.day, daysInMonth(next.year, next.month));
    dateValue.current = next;
    if (!confirmingDate.current) setDate(next);
  }

  function changeTime(part: 'hour' | 'minute', value: number) {
    const next = {...timeValue.current, [part]: value};
    timeValue.current = next;
    setTime(next);
  }

  function resetDate() {
    dateValue.current = {year: 2024, month: 1, day: 31};
    setDate(dateValue.current);
  }

  async function confirmDate() {
    if (busy) {
      return;
    }
    setBusy(true);
    confirmingDate.current = true;
    try {
      await Promise.all([
        yearRef.current!.settle(),
        monthRef.current!.settle(),
        dayRef.current!.settle(),
      ]);
      const next = dateValue.current;
      setDate(next);
      setResult(
        `已确认日期：${next.year}-${String(next.month).padStart(2, '0')}-${String(next.day).padStart(2, '0')}`,
      );
    } catch {
      setResult('列表刚刚发生变化，请重新确认。');
    } finally {
      confirmingDate.current = false;
      setBusy(false);
    }
  }

  async function confirmTime() {
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      await Promise.all([
        hourRef.current!.settle(),
        minuteRef.current!.settle(),
      ]);
      const {hour, minute} = timeValue.current;
      setResult(
        `已确认时间：${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      );
    } catch {
      setResult('列表刚刚发生变化，请重新确认。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.page}>
        <Text style={styles.eyebrow}>WHEEL PICKER / EXAMPLES</Text>
        <Text style={styles.title}>转动之间，恰到好处。</Text>
        <Text style={styles.description}>
          轻拖微调，甩动快选，也可以轻点相邻项。滚动与吸附由原生列表处理。
        </Text>
        <View style={styles.toolbar}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setLoop(!loop)}
            style={[styles.chip, loop && styles.chipActive]}
          >
            <Text style={styles.chipText}>循环 {loop ? '开' : '关'}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setLargeFont(!largeFont)}
            style={[styles.chip, largeFont && styles.chipActive]}
          >
            <Text style={styles.chipText}>
              大字号 {largeFont ? '开' : '关'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={resetDate}
            style={styles.chip}
          >
            <Text style={styles.chipText}>重置到 1 月 31 日</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>日期联动</Text>
          <Text style={styles.caption}>
            从 31 日切换到 2 月，观察日期列；滚动月份时直接确认。
          </Text>
          <View style={styles.wheelRow}>
            <WheelPicker
              ref={yearRef}
              data={years}
              value={date.year}
              onValueChange={(value) => changeDate('year', value)}
              loop={loop}
              width={96}
              selectedItemTextStyle={selectedStyle}
              accessibilityLabel="年份"
              testID="year-wheel"
            />
            <Text style={styles.unit}>年</Text>
            <WheelPicker
              ref={monthRef}
              data={months}
              value={date.month}
              onValueChange={(value) => changeDate('month', value)}
              loop={loop}
              width={64}
              selectedItemTextStyle={selectedStyle}
              accessibilityLabel="月份"
              testID="month-wheel"
            />
            <Text style={styles.unit}>月</Text>
            <WheelPicker
              ref={dayRef}
              data={days}
              value={date.day}
              onValueChange={(value) => changeDate('day', value)}
              loop={loop}
              width={64}
              selectedItemTextStyle={selectedStyle}
              accessibilityLabel="日期"
              testID="day-wheel"
            />
            <Text style={styles.unit}>日</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={confirmDate}
            style={styles.button}
          >
            <Text style={styles.buttonText}>确认日期</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>时间选择</Text>
          <Text style={styles.caption}>
            23 ↔ 00、59 ↔ 00 连续切换。确认会立即结束惯性并取最终值。
          </Text>
          <View style={styles.wheelRow}>
            <WheelPicker
              ref={hourRef}
              data={hours}
              value={time.hour}
              onValueChanging={(hour) => changeTime('hour', hour)}
              onValueChange={(hour) => changeTime('hour', hour)}
              loop={loop}
              width={96}
              selectedItemTextStyle={selectedStyle}
              accessibilityLabel="小时"
              testID="hour-wheel"
            />
            <Text style={styles.colon}>:</Text>
            <WheelPicker
              ref={minuteRef}
              data={minutes}
              value={time.minute}
              onValueChange={(minute) => changeTime('minute', minute)}
              loop={loop}
              width={96}
              selectedItemTextStyle={selectedStyle}
              accessibilityLabel="分钟"
              testID="minute-wheel"
            />
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={confirmTime}
            style={styles.button}
          >
            <Text style={styles.buttonText}>确认时间</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>自定义内容 & 长列表</Text>
          <Text style={styles.caption}>
            左侧自定义文字与标记；右侧 1,000
            项列表展示指定字体、左右对齐、选中样式和分隔线定制。
          </Text>
          <View style={styles.wheelRow}>
            <WheelPicker
              data={options}
              value={relation}
              onValueChange={setRelation}
              renderItem={renderCustomItem}
              renderSelectedItem={renderCustomItem}
              itemHeight={44}
              loop={loop}
              width={110}
              accessibilityLabel="提醒关系"
            />
            <WheelPicker
              data={longList}
              value={longValue}
              onValueChange={setLongValue}
              width={190}
              itemHeight={44}
              itemTextStyle={styles.longText}
              unselectedItemTextStyle={styles.longUnselectedText}
              selectedItemTextStyle={styles.longSelectedText}
              indicatorColor="#8fc7b0"
              indicatorThickness={1}
              indicatorStyle={styles.longIndicator}
              accessibilityLabel="长列表"
              testID="long-wheel"
            />
          </View>
        </View>
        <View accessibilityLiveRegion="polite" style={styles.result}>
          <Text style={styles.resultText}>{result}</Text>
        </View>
        <Text style={styles.footer}>
          网页示例用于交互预览；iOS、Android 与 Harmony 手感需在设备上验收。
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#f2f5f7'},
  page: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingVertical: 42,
  },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 2,
    color: '#50736d',
    fontWeight: '700',
    marginBottom: 16,
  },
  title: {fontSize: 30, fontWeight: '700', color: '#203c39', marginBottom: 12},
  description: {
    fontSize: 14,
    lineHeight: 24,
    color: '#657775',
    marginBottom: 22,
  },
  toolbar: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20},
  chip: {
    borderWidth: 1,
    borderColor: '#d5dfdd',
    borderRadius: 20,
    paddingVertical: 9,
    paddingHorizontal: 14,
    backgroundColor: '#fff',
  },
  chipActive: {backgroundColor: '#dceee8', borderColor: '#bad8cd'},
  chipText: {fontSize: 12, color: '#315b51'},
  card: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e1e8e6',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 17,
    color: '#203c39',
    fontWeight: '600',
    marginBottom: 8,
  },
  caption: {fontSize: 12, lineHeight: 21, color: '#81908c'},
  wheelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 12,
  },
  unit: {fontSize: 13, color: '#81908c', width: 18},
  colon: {fontSize: 22, color: '#4c655e', paddingHorizontal: 10},
  button: {
    backgroundColor: '#285e50',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  buttonText: {fontSize: 14, fontWeight: '600', color: '#fff'},
  largeText: {fontSize: 28, fontWeight: '500'},
  customItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  customText: {fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif'},
  badge: {
    fontSize: 8,
    fontWeight: '700',
    color: '#a76a33',
    backgroundColor: '#fbefdb',
    padding: 3,
    borderRadius: 3,
    marginLeft: 5,
  },
  longText: {
    fontSize: 13,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    textAlign: 'left',
  },
  longUnselectedText: {color: '#9AA6A1'},
  longSelectedText: {fontSize: 14, fontWeight: '600', color: '#285e50'},
  longIndicator: {
    backgroundColor: '#f2f8f5',
    marginHorizontal: 4,
    borderRadius: 6,
  },
  result: {
    backgroundColor: '#e2eee8',
    borderRadius: 12,
    padding: 16,
    marginTop: 4,
  },
  resultText: {fontSize: 13, lineHeight: 22, color: '#285e50'},
  footer: {
    fontSize: 11,
    lineHeight: 20,
    color: '#8b9994',
    marginTop: 16,
    textAlign: 'center',
  },
});
