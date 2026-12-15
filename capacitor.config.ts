import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.nathanielschool.maatu",
  appName: "Maatu",
  webDir: "out",
  backgroundColor: "#0A0D16",
  server: {
    androidScheme: "https",
    iosScheme: "capacitor",
  },
  ios: {
    contentInset: "automatic",
    allowsLinkPreview: false,
    preferredContentMode: "mobile",
  },
  android: {
    backgroundColor: "#0A0D16",
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      backgroundColor: "#0A0D16",
      showSpinner: false,
    },
    SystemBars: {
      style: "DARK",
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#0A0D16",
    },
  },
};

export default config;
