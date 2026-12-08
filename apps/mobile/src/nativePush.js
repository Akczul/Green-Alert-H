import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import Constants from "expo-constants";
import { createPushManager } from "./push";
const key = "greenalert.push.v1",
  options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const store = {
  get: async () => {
    const value = await SecureStore.getItemAsync(key, options);
    return value ? JSON.parse(value) : null;
  },
  set: (value) => SecureStore.setItemAsync(key, JSON.stringify(value), options),
  clear: () => SecureStore.deleteItemAsync(key, options),
};
export const createNativePush = (ports) =>
  createPushManager({
    ...ports,
    notifications: Notifications,
    store,
    physical: Device.isDevice,
    configured: Constants.expoConfig?.extra?.nativePushConfigured === true,
  });
