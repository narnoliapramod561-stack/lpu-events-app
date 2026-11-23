import React, { memo } from 'react';
import { View, Text, StyleSheet, Pressable, Image, Platform } from 'react-native';
import type { AdEntity } from '../../shared/ads/adTypes.ts';
import { openExternalUrl } from '../../utils/externalLinks.ts';
import { trackMobileAdClick } from '../../telemetry/mobileAdTelemetry.ts';

interface NativeHeroStripProps {
  ad: AdEntity;
}

export const NativeHeroStrip = memo(function NativeHeroStrip({ ad }: NativeHeroStripProps) {
  const handlePress = () => {
    trackMobileAdClick({
      ad_id: ad.id,
      format: ad.format,
      placement: 'HOMEPAGE_HERO_STRIP',
      sponsor_name: ad.sponsor_name,
      redirect_url: ad.redirect_url,
    });
    if (ad.redirect_url) {
      void openExternalUrl(ad.redirect_url, ad.name);
    }
  };

  return (
    <View style={styles.outerContainer}>
      <Pressable
        onPress={handlePress}
        accessibilityRole="link"
        accessibilityLabel={`Sponsored: ${ad.name}`}
        style={({ pressed }) => [
          styles.container,
          pressed && styles.pressed,
        ]}
      >
        <Image
          source={{ uri: ad.image_url }}
          style={styles.image}
          resizeMode="cover"
        />

        {/* Top-left Sponsored Badge */}
        <View style={styles.badgeContainer}>
          <View style={styles.badgeDot} />
          <Text style={styles.badgeText}>{ad.badge_text || 'SPONSORED'}</Text>
        </View>

        {/* Sponsor Name Pill if present */}
        {ad.sponsor_name && (
          <View style={styles.sponsorPill}>
            <Text style={styles.sponsorText} numberOfLines={1}>
              {ad.sponsor_name}
            </Text>
          </View>
        )}

        {/* Bottom CTA Pill */}
        <View style={styles.ctaPill}>
          <Text style={styles.ctaText}>{ad.cta_text || 'Know More'}</Text>
          <Text style={styles.ctaArrow}>↗</Text>
        </View>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  outerContainer: {
    width: '100%',
    paddingHorizontal: 16,
    marginVertical: 10,
  },
  container: {
    width: '100%',
    aspectRatio: 3.6, // Mobile standard 3.6:1 ribbon ratio
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    position: 'relative',
    ...Platform.select({
      ios: {
        shadowColor: '#f59e0b',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 6,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  image: {
    width: '100%',
    height: '100%',
  },
  badgeContainer: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.95)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#0f172a',
    marginRight: 4,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: 0.5,
  },
  sponsorPill: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 0.5,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    maxWidth: 130,
  },
  sponsorText: {
    fontSize: 9,
    fontWeight: '600',
    color: '#fef3c7',
  },
  ctaPill: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 0.5,
    borderColor: 'rgba(245, 158, 11, 0.5)',
  },
  ctaText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#fbbf24',
    marginRight: 2,
  },
  ctaArrow: {
    fontSize: 11,
    fontWeight: '700',
    color: '#fbbf24',
  },
});
