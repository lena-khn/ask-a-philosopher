// Book covers, drawn like printed paperbacks: a picture with a title panel, a full-bleed picture, a framed
// plate on coloured paper, a first edition's title page, or an ornament on coloured paper — with a spine crease, page edge and gloss.
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { BOOKS } from '@/data/books';
import { COVER_ART, coverFor, type Cover, type CoverMotif } from '@/data/covers';
import { fonts } from '@/theme/tokens';

/** Paper colour, ink, and a lighter accent — the way a small press prints two-colour covers. */
const PAPERS = [
  { paper: '#F1E8D6', ink: '#2A1D14', accent: '#9C3B2A' },
  { paper: '#1F2E4A', ink: '#F4ECDD', accent: '#D6AA5A' },
  { paper: '#B5472F', ink: '#FBF1E2', accent: '#F2C879' },
  { paper: '#E9DFC6', ink: '#1E2B24', accent: '#2F5D4A' },
  { paper: '#24392F', ink: '#F2ECD9', accent: '#D8B66A' },
  { paper: '#D9A441', ink: '#2B1B10', accent: '#7C2E1F' },
  { paper: '#4A1F2B', ink: '#F6E9DC', accent: '#E0B57A' },
  { paper: '#DCE3E4', ink: '#1C2A36', accent: '#3F6C88' },
] as const;

/** The part of a title that would be printed on the front. */
export const shortTitle = (t: string) => {
  const cut = t
    .replace(/\s*[;:(].*$/, '')
    .replace(/,\s*(or|vol|volume|with|and other)\b.*$/i, '')
    .replace(/\s+(Complete Works|Collected Works|Volume [\dIVX]+|Vol\.|Being|MDCXC|Edited|A Translation|A New (Translation|Rendering)|A Philosophical Essay|A Treatise|A Book for|In (Ten|\w+) Books|with (Selections|Critical|the Hymn|the Enchei)|From the (Earliest|Essays)|Based on)\b.*$/i, '')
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

export function BookCover({ title, author, edition, width = 132, bookId }: { title: string; author: string; edition?: string; tone?: string; width?: number; bookId?: string }) {
  const k = width / 132;
  const h = Math.round(202 * k);
  const meta = bookId ? BOOKS.find((b) => b.id === bookId) : undefined;
  const cover: Cover = meta ? coverFor(meta) : { layout: 'motif', motif: 'laurel', tone: 0 };
  const c = PAPERS[cover.tone % PAPERS.length];
  const art = cover.art ? COVER_ART[cover.art].image : null;
  const focus = cover.art ? { left: '50%', ...COVER_ART[cover.art].focus } : undefined;
  const name = shortTitle(title);
  const words = name.split(/\s+/);
  const longest = Math.max(...words.map((w) => w.length));
  // Printed titles are set as large as they fit: shrink for long words and long titles.
  const fit = Math.min(1, 10 / longest) * (name.length > 46 ? 0.66 : name.length > 30 ? 0.78 : name.length > 18 ? 0.9 : 1);
  const tiny = width < 48; // too small for words: the picture alone, like a thumbnail
  const titleSize = (base: number) => base * k * fit;
  const label = volumeOf(title) || edition || '';

  const authorText = (color: string, size = 7.2) => (
    <Text style={{ fontFamily: fonts.semibold, fontSize: size * k, letterSpacing: 1.1 * k, color, textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
      {author.toUpperCase()}
    </Text>
  );
  const titleText = (color: string, base: number, lines = 4) => (
    <Text style={{ fontFamily: fonts.serif, fontSize: titleSize(base), lineHeight: titleSize(base) * 1.1, color, textAlign: 'center' }} numberOfLines={lines}>
      {name}
    </Text>
  );
  const editionText = (color: string) =>
    label ? (
      <Text style={{ fontFamily: fonts.italic, fontSize: 5.6 * k, color, textAlign: 'center', opacity: 0.85 }} numberOfLines={1}>
        {label}
      </Text>
    ) : null;

  return (
    <View
      accessible
      accessibilityLabel={`Cover of ${title}`}
      style={{ width, height: h, borderTopLeftRadius: 2 * k, borderBottomLeftRadius: 2 * k, borderTopRightRadius: 4 * k, borderBottomRightRadius: 4 * k, overflow: 'hidden', backgroundColor: c.paper }}>
      {cover.layout === 'panel' && art && (
        <>
          <Image source={art} style={{ width: '100%', height: tiny ? '100%' : '63%' }} contentFit="cover" contentPosition={focus} />
          {!tiny && (
            <View style={{ flex: 1, backgroundColor: c.paper, borderTopWidth: 2.5 * k, borderTopColor: c.accent, paddingLeft: 13 * k, paddingRight: 8 * k, paddingVertical: 5 * k, justifyContent: 'center', gap: 3.5 * k }}>
              {authorText(c.accent)}
              {titleText(c.ink, 17, 3)}
              {editionText(c.ink)}
            </View>
          )}
        </>
      )}

      {cover.layout === 'full' && art && (
        <>
          <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={focus} />
          {!tiny && (
            <>
              <LinearGradient colors={['rgba(0,0,0,0.72)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.65)']} locations={[0, 0.3, 0.55, 1]} style={StyleSheet.absoluteFill} />
              <View style={{ flex: 1, paddingLeft: 14 * k, paddingRight: 9 * k, paddingTop: 14 * k, paddingBottom: 11 * k, justifyContent: 'space-between' }}>
                <View style={{ gap: 5 * k }}>
                  {titleText('#FFF7E8', 21)}
                  <View style={{ alignSelf: 'center', width: 22 * k, height: Math.max(1, 1 * k), backgroundColor: '#E6C27A' }} />
                </View>
                <View style={{ gap: 2 * k }}>
                  {authorText('#FFF7E8', 7.8)}
                  {editionText('#E9DFCB')}
                </View>
              </View>
            </>
          )}
        </>
      )}

      {cover.layout === 'frame' && art && (
        <View style={{ flex: 1, paddingLeft: (tiny ? 4 : 13) * k, paddingRight: (tiny ? 4 : 9) * k, paddingTop: 10 * k, paddingBottom: 9 * k, gap: 7 * k }}>
          {!tiny && <View style={{ minHeight: 44 * k, justifyContent: 'center' }}>{titleText(c.ink, 18, 3)}</View>}
          <View style={{ flex: 1, borderWidth: Math.max(1, 1.4 * k), borderColor: c.accent, padding: 2 * k }}>
            <Image source={art} style={{ flex: 1 }} contentFit="cover" contentPosition={focus} />
          </View>
          {!tiny && (
            <View style={{ gap: 2 * k }}>
              {authorText(c.accent)}
              {editionText(c.ink)}
            </View>
          )}
        </View>
      )}

      {cover.layout === 'page' && art && (
        // The first edition's own title page, as printed.
        <View style={{ flex: 1, backgroundColor: '#EFE6D2' }}>
          <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={focus} />
        </View>
      )}

      {(cover.layout === 'motif' || !art) && (
        <View style={{ flex: 1, paddingLeft: (tiny ? 2 : 14) * k, paddingRight: (tiny ? 2 : 9) * k, paddingVertical: 11 * k, alignItems: 'center', justifyContent: tiny ? 'center' : 'space-between' }}>
          {!tiny && authorText(c.accent)}
          <Motif kind={cover.motif} size={(tiny ? 100 : 82) * k} color={c.ink} accent={c.accent} />
          {!tiny && (
            <View style={{ gap: 4 * k, alignSelf: 'stretch' }}>
              {titleText(c.ink, 19, 3)}
              {editionText(c.ink)}
            </View>
          )}
        </View>
      )}

      <Binding k={k} width={width} />
    </View>
  );
}
