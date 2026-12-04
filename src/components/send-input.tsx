// A message box where pressing Enter sends — on a computer keyboard and on the phone's keyboard
// (its key shows "Send"). Shift+Enter still makes a new line on a computer.
// It starts one line high, so the grey placeholder sits exactly in the middle, and grows as you type.
import React, { useLayoutEffect, useRef, type ComponentProps } from 'react';
import { Platform, StyleSheet, TextInput, type TextInputKeyPressEvent } from 'react-native';

type Props = ComponentProps<typeof TextInput> & { onSend: () => void };

// Android leaves extra space above the letters; iOS adds its own top inset to multi-line boxes.
const centred = StyleSheet.create({
  native: { textAlignVertical: 'center', includeFontPadding: false },
});

export function SendInput({ onSend, style, ...props }: Props) {
  if (Platform.OS === 'web') return <WebSendInput onSend={onSend} style={style} {...props} />;
  return (
    <TextInput
      {...props}
      style={[centred.native, Platform.OS === 'ios' && { paddingTop: 0, paddingBottom: 0 }, style]}
      submitBehavior="submit"
      returnKeyType="send"
      enterKeyHint="send"
      onSubmitEditing={() => onSend()}
    />
  );
}

function WebSendInput({ onSend, style, ...props }: Props) {
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  // A browser text box doesn't grow by itself: fit it to its text (the style's maxHeight still applies).
  useLayoutEffect(() => {
    const box = ref.current as unknown as HTMLTextAreaElement | null;
    if (!box?.style) return;
    box.style.height = 'auto';
    if (props.value) box.style.height = `${box.scrollHeight}px`;
  }, [props.value]);
  return (
    <TextInput
      {...props}
      ref={ref}
      numberOfLines={1}
      style={style}
      enterKeyHint="send"
      onKeyPress={(e: TextInputKeyPressEvent) => {
        const ev = e.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean };
        if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
          e.preventDefault();
          onSend();
        }
      }}
    />
  );
}
