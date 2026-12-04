// Your profile photo, or your initial on a warm circle when you haven't added one
// (or when the photo can't be loaded, e.g. a phone-only copy that has expired).
import { Image } from 'expo-image';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { fonts } from '@/theme/tokens';

export function Avatar({ url, name, size }: { url?: string; name: string; size: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  const show = !!url && failed !== url;
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#2A2622', borderWidth: 1, borderColor: '#3C3C3C', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {show ? (
        <Image source={{ uri: url }} style={{ width: size, height: size }} contentFit="cover" accessibilityLabel="Your profile photo" onError={() => setFailed(url ?? null)} />
      ) : (
        <Text style={{ fontFamily: fonts.serif, fontSize: size * 0.44, color: '#E8D0A0' }}>{(name || '?')[0].toUpperCase()}</Text>
      )}
    </View>
  );
}
