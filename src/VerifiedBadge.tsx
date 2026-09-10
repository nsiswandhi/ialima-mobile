// src/VerifiedBadge.tsx
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './theme';

// Small "verified member" checkmark shown top-left over an avatar, for an
// already-registered/activated app member (is_member === true) — as opposed
// to an imported-but-never-activated alumni record. Purely presentational:
// the caller wraps its avatar element(s) in a `position: 'relative'`
// container and renders <VerifiedBadge /> as a sibling; this positions
// itself `absolute` inside that container. Uses a non-negative inset
// (rather than overlapping the outer edge) so it isn't clipped by a parent
// with `overflow: 'hidden'` and rounded corners (e.g. BrandCard-style cards).
//
// `size` scales the whole badge (icon + box + inset) proportionally from the
// default small badge — pass a larger value for a big profile-header avatar
// (e.g. ProfileView's 104px avatar) where the default size reads as too
// small next to it. Default stays 12 so every existing call site (list rows,
// grid cards) is unaffected.
//
// `inset` overrides the default top/left offset — pass a smaller or negative
// value to push the badge further toward the corner (up/left) so it covers
// less of the avatar underneath, e.g. on a large profile-header avatar where
// the default proportional inset centers it too far over the face.
export default function VerifiedBadge({ size = 12, inset }: { size?: number; inset?: number }) {
  const box = size + 3;
  const resolvedInset = inset ?? Math.round(size / 6);
  return (
    <View
      style={[styles.badge, { top: resolvedInset, left: resolvedInset, width: box, height: box, borderRadius: box / 2 }]}
      accessibilityRole="image"
      accessibilityLabel="Member terverifikasi"
    >
      <Ionicons name="checkmark-circle" size={size} color={colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center',
  },
});
