import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { PayBrand } from '../../billing/billing';

/**
 * A payment brand's mark on a small white tile, as on a checkout page.
 * Drawn here rather than shipped as images; each is the brand's plain
 * wordmark or symbol in its own colours.
 */
export function PayLogo({ brand, width = 46 }: { brand: PayBrand; width?: number }) {
  const height = Math.round(width * 0.68);
  return (
    <View style={[styles.tile, { width, height }]}>
      <Svg width={width - 8} height={height - 8} viewBox="0 0 40 24">
        {brand === 'visa' && (
          <SvgText x="20" y="17.5" fontSize="13.5" fontWeight="900" fontStyle="italic" fill="#1A1F71" textAnchor="middle" letterSpacing="0.4">
            VISA
          </SvgText>
        )}
        {brand === 'mastercard' && (
          <>
            <Circle cx="15" cy="12" r="8" fill="#EB001B" />
            <Circle cx="25" cy="12" r="8" fill="#F79E1B" />
            <Path d="M20 5.75a8 8 0 0 1 0 12.5 8 8 0 0 1 0-12.5z" fill="#FF5F00" />
          </>
        )}
        {brand === 'amex' && (
          <>
            <Rect x="4" y="2" width="32" height="20" rx="3" fill="#1F72CD" />
            <SvgText x="20" y="15.5" fontSize="8" fontWeight="900" fill="#FFFFFF" textAnchor="middle" letterSpacing="0.3">
              AMEX
            </SvgText>
          </>
        )}
        {brand === 'paypal' && (
          <>
            <Path d="M15.2 3h7.100c3.300 0 5.300 1.900 4.800 5-.6 3.600-3.100 5.400-6.600 5.400h-2l-.9 5.600h-4.500z" fill="#003087" />
            <Path d="M18.200 6.600h6.200c2.900 0 4.600 1.700 4.200 4.500-.5 3.300-2.800 5-6 5h-1.700l-.8 4.900h-4.100z" fill="#0070E0" />
          </>
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
