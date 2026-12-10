import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { Camera, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';

import type { LiveLocationPoint } from '../../lib/live-location';
import { useTheme } from '../../lib/theme-context';

const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

type Props = {
  sessionId: string;
  ownLocation: LiveLocationPoint;
  peerLocation: LiveLocationPoint | null;
};

/** Native-only MapLibre renderer. This file is never resolved by the web bundle. */
export default function LiveLocationMap({ sessionId, ownLocation, peerLocation }: Props) {
  const { colors, shadows } = useTheme();
  const cameraRef = useRef<CameraRef>(null);
  const hasCenteredBothRef = useRef(false);

  useEffect(() => {
    hasCenteredBothRef.current = false;
  }, [sessionId]);

  useEffect(() => {
    if (peerLocation && !hasCenteredBothRef.current) {
      hasCenteredBothRef.current = true;
      const midpointLongitude = (ownLocation.longitude + peerLocation.longitude) / 2;
      const midpointLatitude = (ownLocation.latitude + peerLocation.latitude) / 2;
      const coordinateSpan = Math.max(
        Math.abs(ownLocation.latitude - peerLocation.latitude),
        Math.abs(ownLocation.longitude - peerLocation.longitude),
      );
      const zoom =
        coordinateSpan > 0.5 ? 8 :
        coordinateSpan > 0.15 ? 10 :
        coordinateSpan > 0.05 ? 12 :
        coordinateSpan > 0.015 ? 14 : 15;

      cameraRef.current?.easeTo({
        center: [midpointLongitude, midpointLatitude],
        zoom,
        duration: 700,
        easing: 'ease',
      });
    } else if (!hasCenteredBothRef.current) {
      cameraRef.current?.easeTo({
        center: [ownLocation.longitude, ownLocation.latitude],
        zoom: 15,
        duration: 500,
        easing: 'ease',
      });
    }
  }, [ownLocation, peerLocation]);

  return (
    <Map
      style={{ flex: 1 }}
      mapStyle={MAP_STYLE_URL}
      attribution
      logo
      compass
      scaleBar
      attributionPosition={{ bottom: 8, right: 8 }}
      logoPosition={{ bottom: 8, left: 8 }}
      compassPosition={{ top: 16, right: 16 }}
      scaleBarPosition={{ top: 16, left: 16 }}
    >
      <Camera
        ref={cameraRef}
        initialViewState={{
          center: [ownLocation.longitude, ownLocation.latitude],
          zoom: 15,
        }}
      />
      <Marker lngLat={[ownLocation.longitude, ownLocation.latitude]}>
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 20,
            backgroundColor: colors.primary,
            borderWidth: 4,
            borderColor: colors.white,
            ...shadows.floating,
          }}
        />
      </Marker>
      {peerLocation && (
        <Marker lngLat={[peerLocation.longitude, peerLocation.latitude]}>
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: 20,
              backgroundColor: '#E2556A',
              borderWidth: 4,
              borderColor: colors.white,
              ...shadows.floating,
            }}
          />
        </Marker>
      )}
    </Map>
  );
}
