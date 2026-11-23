import React, { memo } from 'react';
import { View, Text, StyleSheet, Pressable, Image, Platform } from 'react-native';
import type { AdEntity } from '../../shared/ads/adTypes.ts';
import { openExternalUrl } from '../../utils/externalLinks.ts';
import { trackMobileAdClick } from '../../telemetry/mobileAdTelemetry.ts';

interface NativeAdReelCardProps {
  ad: AdEntity;
}

export const NativeAdReelCard = memo(function NativeAdReelCard({ ad }: NativeAdReelCardProps) {
  const handlePress = () => {
    trackMobileAdClick({
      ad_id: ad.id,
      format: ad.format,
      placement: 'HAPPENING_TODAY',
      sponsor_name: ad.sponsor_name,
      redirect_url: ad.redirect_url,
    });
    if (ad.redirect_url) {
      void openExternalUrl(ad.redirect_url, ad.name);
    }
  };

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="link"
      accessibilityLabel={`Sponsored: ${ad.name}`}
      style={({ pressed }) => [
        styles.card,
        pressed && styles.pressed,
      ]}
    >
      {/* 16:9 Image Stage */}
      <View style={styles.imageContainer}>
        <Image
          source={{ uri: ad.image_url }}
          style={styles.image}
          resizeMode="cover"
        />

        <View style={styles.badge}>
          <View style={styles.badgeDot} />
          <Text style={styles.badgeText}>{ad.badge_text || 'SPONSORED'}</Text>
        </View>

        {ad.sponsor_name && (
          <View style={styles.sponsorBadge}>
            <Text style={styles.sponsorText} numberOfLines={1}>
              {ad.sponsor_name}
            </Text>
          </View>
        )}
      </View>

      {/* Info Deck */}
      <View style={styles.deck}>
        <Text style={styles.title} numberOfLines={1}>
          {ad.name}
        </Text>

        <View style={styles.metaRow}>
          <View style={styles.tagPill}>
            <Text style={styles.tagText}>Featured Sponsor</Text>
          </View>

          <View style={styles.ctaPill}>
            <Text style={styles.ctaText}>{ad.cta_text || 'Know More'}</Text>
            <Text style={styles.ctaArrow}>↗</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    width: 280,
    backgroundColor: '#0f172a',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
    marginRight: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.18,
        shadowRadius: 6,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  imageContainer: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#020617',
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  badge: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.95)',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  badgeDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
    backgroundColor: '#0f172a',
    marginRight: 3.5,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: 0.5,
  },
  sponsorBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
    borderWidth: 0.5,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    maxWidth: 110,
  },
  sponsorText: {
    fontSize: 8.5,
    fontWeight: '600',
    color: '#fef3c7',
  },
  deck: {
    padding: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tagPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#94a3b8',
  },
  ctaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 0.5,
    borderColor: 'rgba(245, 158, 11, 0.35)',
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
