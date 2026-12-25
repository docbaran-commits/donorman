import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.docbaran.donorman',
  appName: 'DonorMan',
  webDir: 'out',
  // The web UI lays itself out for every window: phone, sideways, iPad, Split View.
  ios: {
    contentInset: 'automatic',
    // The calculator is one fixed screen. The guide scrolls inside the page.
    scrollEnabled: false,
  },
};

export default config;
