import { Stack } from 'expo-router';
import { useTheme } from '@/theme/theme';
export default function AuthLayout() { const { c } = useTheme(); return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}><Stack.Screen name="index" /><Stack.Screen name="login" /><Stack.Screen name="register" /><Stack.Screen name="forgot" /><Stack.Screen name="google" /></Stack>; }
