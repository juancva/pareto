export const getPermissionsAsync = jest.fn().mockResolvedValue({ status: "granted" });
export const requestPermissionsAsync = jest.fn().mockResolvedValue({ status: "granted" });
export const getExpoPushTokenAsync = jest.fn().mockResolvedValue({ data: "ExponentPushToken[test-token]" });
export const setNotificationHandler = jest.fn();
export const addNotificationReceivedListener = jest.fn(() => ({ remove: jest.fn() }));
export const addNotificationResponseReceivedListener = jest.fn(() => ({ remove: jest.fn() }));
export const setNotificationChannelAsync = jest.fn();
export const AndroidImportance = { DEFAULT: 3 };
