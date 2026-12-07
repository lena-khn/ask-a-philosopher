// Book covers, in two looks that alternate on the shelf, both with the book's painting in its own colours:
// an editorial hardcover (off-white paper, a letter-spaced serif title, an ornament rule, the painting
// beyond a torn-paper edge) and a classic paperback (the painting full-bleed, the title on a colour band).
// Each book's picture is baked by tools/build-covers.py; here the words go on top. A spine crease, gloss and page edge
// make it a printed object.
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { BOOKS } from '@/data/books';
import { coverFor, type CoverMotif } from '@/data/covers';
import { fonts } from '@/theme/tokens';
/** The part of a title that would be printed on the front. */
export const shortTitle = (t: string) => {
  const cut = t
    .replace(/\s*[;:(].*$/, '')
    .replace(/,\s*(or|vol|volume|with|and other)\b.*$/i, '')
    .replace(/\s+(Complete Works|Collected Works|Volume [\dIVX]+|Vol\.|Being|MDCXC|Edited|A Translation|A New (Translation|Rendering)|A Philosophical Essay|A Treatise|A Book for|In (Ten|\w+) Books|with (Selections|Critical|the Hymn|the Enchei)|From the (Earliest|Essays)|Based on|Ein Buch|Eine Auslegung|Eine Streitschrift|Wie man|Versuch einer|Vorspiel)\b.*$/i, '')
    .replace(/[\s,.–-]+$/, '')
    .trim();
  return cut.length > 2 ? cut : t;
};
const volumeOf = (t: string) => {
  const m = /\b(?:vol(?:ume)?\.?|band|part)\s+([\dIVX]+|one|two|three|four|five)\b/i.exec(t);
  return m ? `Volume ${m[1]}` : '';
};

/** Line ornaments, drawn in a 100×100 box. */
function Motif({ kind, size, color, accent }: { kind: CoverMotif; size: number; color: string; accent: string }) {
  const p = { stroke: color, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const turns = (n: number) => Array.from({ length: n }, (_, i) => (360 / n) * i);
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {kind === 'sun' && (
        <>
          <Circle cx={50} cy={50} r={19} fill={accent} />
          <Circle cx={50} cy={50} r={24} {...p} />
          {turns(24).map((a, i) => (
            <Path key={a} d={i % 2 ? 'M50 21V12' : 'M50 21C47 15 53 11 50 4'} {...p} transform={`rotate(${a} 50 50)`} />
          ))}
        </>
      )}
      {kind === 'lotus' && (
        <>
          <Circle cx={50} cy={40} r={26} fill={accent} opacity={0.9} />
          {[-64, -42, -21, 0, 21, 42, 64].map((a) => (
            <Path key={a} d="M50 78C38 62 40 42 50 28C60 42 62 62 50 78Z" {...p} transform={`rotate(${a} 50 78)`} />
          ))}
          <Path d="M14 84C30 80 70 80 86 84M24 90C38 87 62 87 76 90" {...p} />
        </>
      )}
      {kind === 'wave' && (
        <>
          <Circle cx={66} cy={26} r={14} fill={accent} />
          {[0, 1, 2, 3].map((r) => (
            <Path key={r} d={`M${r % 2 ? -10 : 0} ${56 + r * 11}${' q10 -13 20 0 t20 0 t20 0 t20 0 t20 0 t20 0'}`} {...p} />
          ))}
          <Path d="M8 50L28 26L40 40L52 22L72 48" {...p} />
        </>
      )}
      {kind === 'star' && (
        <>
          {turns(4).map((a) => (
            <Path key={a} d="M50 8L80 50L50 92L20 50Z" {...p} transform={`rotate(${a / 2} 50 50)`} />
          ))}
          <G>
            {turns(8).map((a) => (
              <Path key={a} d="M50 30L56 44L50 50L44 44Z" fill={accent} transform={`rotate(${a} 50 50)`} />
            ))}
          </G>
          <Circle cx={50} cy={50} r={44} {...p} strokeWidth={1.2} />
        </>
      )}
      {kind === 'laurel' && (
        <>
          <Circle cx={50} cy={52} r={13} fill={accent} />
          <Path d="M48 90C20 86 12 54 26 18M52 90C80 86 88 54 74 18" {...p} />
          {[0, 1, 2, 3, 4].map((i) => (
            <G key={i}>
              <Path d={`M${18 + (i === 0 ? 6 : i === 4 ? 8 : 0)} ${28 + i * 13}c-10 -2 -13 -9 -12 -14c8 1 13 6 12 14z`} fill={color} />
              <Path d={`M${82 - (i === 0 ? 6 : i === 4 ? 8 : 0)} ${28 + i * 13}c10 -2 13 -9 12 -14c-8 1 -13 6 -12 14z`} fill={color} />
            </G>
          ))}
        </>
      )}
      {kind === 'column' && (
        <>
          <Circle cx={50} cy={30} r={22} fill={accent} />
          <Path d="M26 90H74M30 84H70M34 84V36M66 84V36M42 80V40M50 80V40M58 80V40M28 34H72" {...p} />
          <Path d="M28 34c-8 0 -8 -10 0 -10c5 0 5 6 1 6M72 34c8 0 8 -10 0 -10c-5 0 -5 6 -1 6M28 24H72" {...p} />
        </>
      )}
    </Svg>
  );
}

/** What makes it a printed object: the crease beside the spine, a soft gloss and the page edge. */
function Binding({ k, width }: { k: number; width: number }) {
  return (
    <>
      <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.14)']} locations={[0, 0.42, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,0,0,0.38)', 'rgba(255,255,255,0.18)', 'rgba(0,0,0,0.26)', 'rgba(0,0,0,0)']}
        locations={[0, 0.35, 0.6, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: Math.max(4, 11 * k) }}
      />
      {width > 40 && <View pointerEvents="none" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,0.35)' }} />}
    </>
  );
}

const CREAM = '#F1E8D8';

/** A short rule with a diamond in the middle, as under the title of a hardcover. */
function Rule({ color, k }: { color: string; k: number }) {
  const line = { width: 22 * k, height: Math.max(0.6, 0.7 * k), backgroundColor: color, opacity: 0.75 };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 4 * k }}>
      <View style={line} />
      <View style={{ width: 3.4 * k, height: 3.4 * k, backgroundColor: color, transform: [{ rotate: '45deg' }] }} />
      <View style={line} />
    </View>
  );
}

export function BookCover({ title, author, edition, width = 132, bookId }: { title: string; author: string; edition?: string; tone?: string; width?: number; bookId?: string }) {
  const k = width / 132;
  const h = Math.round(202 * k);
  const meta = bookId ? BOOKS.find((b) => b.id === bookId) : undefined;
  const cover = meta ? coverFor(meta) : undefined;
  const family = cover?.family ?? 'motif';
  const flip = cover?.variant === 1;
  const accent = cover?.accent ?? '#D6AA5A';
  const name = shortTitle(title);
  const words = name.split(/\s+/);
  const longest = Math.max(...words.map((w) => w.length));
  const lengthFit = name.length > 46 ? 0.66 : name.length > 30 ? 0.78 : name.length > 18 ? 0.9 : 1;
  const tiny = width < 48; // too small for words: the picture alone, like a thumbnail
  const label = volumeOf(title) || edition || '';
  const num = cover?.num ?? '01';

  // Editorial: capitals, letter-spaced, in the cover's muted colour.
  const capsSize = 15.5 * k * Math.min(1, 8.5 / longest) * lengthFit;
  const capsTitle = (
    <Text style={{ fontFamily: fonts.serif, fontSize: capsSize, lineHeight: capsSize * 1.12, letterSpacing: capsSize * 0.08, color: accent, textAlign: 'center' }} numberOfLines={4}>
      {name.toUpperCase()}
    </Text>
  );
  const smallCaps = (text: string, color: string, size = 4.9) => (
    <Text style={{ fontFamily: fonts.medium, fontSize: size * k, letterSpacing: 0.9 * k, color, textAlign: 'center' }} numberOfLines={2}>
      {text.toUpperCase()}
    </Text>
  );
  // long names get smaller (adjustsFontSizeToFit does nothing on the web)
  const authorCaps = (color: string, size = 8.6) => (
    <Text style={{ fontFamily: fonts.serif, fontSize: Math.min(size, (size * 14) / Math.max(author.length, 1)) * k, letterSpacing: 1.3 * k, color, textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
      {author.toUpperCase()}
    </Text>
  );
  // Classic: the title in cream capitals on the colour band under (or over) the painting.
  const bandSize = 12.5 * k * Math.min(1, 9 / longest) * lengthFit;
  const bandTitle = (
    <Text style={{ fontFamily: fonts.serif, fontSize: bandSize, lineHeight: bandSize * 1.12, letterSpacing: bandSize * 0.07, color: CREAM, textAlign: 'center' }} numberOfLines={3}>
      {name.toUpperCase()}
    </Text>
  );
  const band = (
    <View style={{ flex: 1, justifyContent: 'center', gap: 4 * k }}>
      {smallCaps(author, accent, 5.4)}
      {bandTitle}
      {!!label && smallCaps(label, 'rgba(241,232,216,0.6)', 4.4)}
    </View>
  );
  const pad = { paddingLeft: 13 * k, paddingRight: 9 * k };

  return (
    <View
      accessible
      accessibilityLabel={`Cover of ${title}`}
      style={{ width, height: h, borderTopLeftRadius: 2 * k, borderBottomLeftRadius: 2 * k, borderTopRightRadius: 4 * k, borderBottomRightRadius: 4 * k, overflow: 'hidden', backgroundColor: cover?.paper ?? '#2F2720' }}>
      {cover && <Image source={cover.image} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} />}

      {!tiny && family === 'editorial' && !flip && (
        <>
          <View style={[pad, { height: h * 0.5, paddingTop: 11 * k, alignItems: 'center' }]}>
            {smallCaps(`No. ${num}`, '#8C8273')}
            <View style={{ flex: 1, justifyContent: 'center', gap: 5 * k, alignSelf: 'stretch' }}>
              {capsTitle}
              <Rule color={accent} k={k} />
              {!!label && smallCaps(label, '#7D7468', 4.6)}
            </View>
          </View>
          <View style={[pad, { position: 'absolute', left: 0, right: 0, bottom: 10 * k }]}>{authorCaps('#FBF4E6')}</View>
        </>
      )}

      {!tiny && family === 'editorial' && flip && (
        <>
          <View style={[pad, { position: 'absolute', left: 0, right: 0, top: 10 * k }]}>{authorCaps('#FBF4E6')}</View>
          <View style={[pad, { position: 'absolute', left: 0, right: 0, bottom: 0, top: h * 0.5, paddingBottom: 9 * k, alignItems: 'center' }]}>
            <View style={{ flex: 1, justifyContent: 'center', gap: 5 * k, alignSelf: 'stretch' }}>
              {capsTitle}
              <Rule color={accent} k={k} />
              {!!label && smallCaps(label, '#7D7468', 4.6)}
            </View>
            {smallCaps(`No. ${num}`, '#8C8273')}
          </View>
        </>
      )}

      {!tiny && family === 'classic' && (
        <View style={[pad, { position: 'absolute', left: 0, right: 0, height: h * 0.31, paddingVertical: 6 * k }, flip ? { top: 0 } : { bottom: 0 }]}>{band}</View>
      )}

      {family === 'motif' && (
        <View style={{ flex: 1, paddingLeft: (tiny ? 2 : 14) * k, paddingRight: (tiny ? 2 : 9) * k, paddingVertical: 11 * k, alignItems: 'center', justifyContent: tiny ? 'center' : 'space-between' }}>
          {!tiny && authorCaps(accent, 7.4)}
          <Motif kind={cover?.motif ?? 'laurel'} size={(tiny ? 100 : 78) * k} color={CREAM} accent={accent} />
          {!tiny && <View style={{ alignSelf: 'stretch', gap: 4 * k }}>{bandTitle}{!!label && smallCaps(label, 'rgba(241,232,216,0.62)', 4.6)}</View>}
        </View>
      )}

      <Binding k={k} width={width} />
    </View>
  );
}
