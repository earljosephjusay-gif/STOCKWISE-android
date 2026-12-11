import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "ph.edu.stockwise.app",
  appName: "STOCKWISE",
  webDir: "out",
  backgroundColor: "#f1f5f9",
  android: {
    allowMixedContent: false,
  },
  server: {
    androidScheme: "https",
  },
};

export default config;
