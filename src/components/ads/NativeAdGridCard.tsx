import React, { memo } from 'react';
import { View, Text, StyleSheet, Pressable, Image, Platform } from 'react-native';
import type { AdEntity } from '../../shared/ads/adTypes.ts';
import { openExternalUrl } from '../../utils/externalLinks.ts';
import { trackMobileAdClick } from '../../telemetry/mobileAdTelemetry.ts';

interface NativeAdGridCardProps {
  ad: AdEntity;
}

export const NativeAdGridCard = memo(function NativeAdGridCard({ ad }: NativeAdGridCardProps) {
  const handlePress = () => {
    trackMobileAdClick({
      ad_id: ad.id,
      format: ad.format,
      placement: 'EVENT_GRID_FEED',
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
          styles.card,
          pressed && styles.pressed,
        ]}
      >
        {/* 16:9 Media Header */}
        <View style={styles.imageContainer}>
          <Image
            source={{ uri: ad.image_url }}
            style={styles.image}
            resizeMode="cover"
          />

          {/* Badge Overlay */}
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

        {/* Content Body */}
        <View style={styles.content}>
          <Text style={styles.title} numberOfLines={2}>
            {ad.name}
          </Text>

          {ad.sponsor_name ? (
            <Text style={styles.subtext} numberOfLines={1}>
              Official partner • {ad.sponsor_name}
            </Text>
          ) : (
            <Text style={styles.subtext} numberOfLines={1}>
              Campus partner promotion
            </Text>
          )}

          {/* Bottom Action Footer */}
          <View style={styles.footer}>
            <Text style={styles.footerLabel}>PARTNER SPOTLIGHT</Text>
            <View style={styles.ctaButton}>
              <Text style={styles.ctaButtonText}>{ad.cta_text || 'Know More'}</Text>
              <Text style={styles.ctaArrow}>↗</Text>
            </View>
          </View>
        </View>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  outerContainer: {
    width: '100%',
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  card: {
    width: '100%',
    backgroundColor: '#0f172a',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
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
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.95)',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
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
    fontSize: 9.5,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: 0.5,
  },
  sponsorBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
    borderWidth: 0.5,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    maxWidth: 140,
  },
  sponsorText: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#fef3c7',
  },
  content: {
    padding: 16,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#ffffff',
    lineHeight: 22,
    marginBottom: 4,
  },
  subtext: {
    fontSize: 12,
    color: '#94a3b8',
    marginBottom: 14,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  footerLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#f59e0b',
    letterSpacing: 0.8,
  },
  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  ctaButtonText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#fbbf24',
    marginRight: 2,
  },
  ctaArrow: {
    fontSize: 12,
    fontWeight: '700',
    color: '#fbbf24',
  },
});
