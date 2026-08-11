import * as Network from "expo-network";
import { Linking, Platform } from "react-native";

/**
 * Numara dogrulama yalnizca hucresel ag uzerinden calisir (tasarim: 01.4).
 * Bu servis tasiyici yolunu kontrol eder ve Wi-Fi ayarlarini acar.
 */
export const TRANSPORT = { CELLULAR: "CELLULAR", WIFI: "WIFI", NONE: "NONE" };

export async function readTransport() {
  try {
    const state = await Network.getNetworkStateAsync();
    if (!state.isConnected) return TRANSPORT.NONE;
    if (state.type === Network.NetworkStateType.CELLULAR) return TRANSPORT.CELLULAR;
    if (state.type === Network.NetworkStateType.WIFI) return TRANSPORT.WIFI;
    return TRANSPORT.NONE;
  } catch {
    return TRANSPORT.NONE;
  }
}

export function openWifiSettings() {
  if (Platform.OS === "android") {
    return Linking.sendIntent("android.settings.WIFI_SETTINGS").catch(() => Linking.openSettings());
  }
  return Linking.openURL("App-Prefs:root=WIFI").catch(() => Linking.openSettings());
}
