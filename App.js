import React, { useState, useEffect } from "react";
import { View } from "react-native";
import {
  NavigationContainer,
  DefaultTheme,
  DarkTheme,
} from "@react-navigation/native";
import { createStackNavigator } from "@react-navigation/stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { restoreSession, onSessionChange } from "./api";
import BuyCouponsScreen from "./screens/BuyCouponsScreen";
import SellCouponsScreen from "./screens/SellCouponsScreen";
import ExchangeCouponsScreen from "./screens/ExchangeCouponsScreen";
import OrdersScreen from "./screens/OrdersScreen";
import ProfileScreen from "./screens/ProfileScreen";
import LoginScreen from "./screens/LoginScreen";
import CouponDetailScreen from "./screens/CouponDetailScreen";
import ReviewReportsScreen from "./screens/ReviewReportsScreen";
import CaseScreen from "./screens/CaseScreen";
import AdminCasesScreen from "./screens/AdminCasesScreen";
import { Loading, ToastHost } from "./ui";
import {
  TAB_BAR,
  icon,
  space,
  type,
  useIsDark,
  useLayout,
  useTheme,
  wide,
} from "./theme";

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();

const icons = {
  Buy: ["cart", "cart-outline"],
  Sell: ["pricetag", "pricetag-outline"],
  Exchange: ["swap-horizontal", "swap-horizontal-outline"],
  Orders: ["receipt", "receipt-outline"],
  Profile: ["person", "person-outline"],
};

const MainTabs = () => {
  const t = useTheme();
  const { isWide } = useLayout();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarIcon: ({ focused, color }) => (
          <Ionicons
            name={icons[route.name][focused ? 0 : 1]}
            size={icon.lg}
            color={color}
          />
        ),
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.muted,
        tabBarActiveBackgroundColor: isWide ? t.accentSoft : undefined,
        tabBarPosition: isWide ? "left" : "bottom",
        tabBarStyle: isWide
          ? {
              backgroundColor: t.surface,
              borderRightColor: t.border,
              minWidth: wide.sidebar,
              width: wide.sidebar,
              paddingTop: space.md,
            }
          : {
              backgroundColor: t.surface,
              borderTopColor: t.border,
              height: TAB_BAR,
              paddingTop: space.xs + 2,
              paddingBottom: space.xs + 2,
            },
        tabBarLabelStyle: {
          ...(isWide ? type.label : type.micro),
          flexShrink: 0,
        },
      })}
    >
      <Tab.Screen name="Buy" component={BuyCouponsScreen} />
      <Tab.Screen name="Sell" component={SellCouponsScreen} />
      <Tab.Screen name="Exchange" component={ExchangeCouponsScreen} />
      <Tab.Screen name="Orders" component={OrdersScreen} />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ title: "Account" }}
      />
    </Tab.Navigator>
  );
};

const App = () => {
  const t = useTheme();
  const dark = useIsDark();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onSessionChange(setIsAuthenticated);
    restoreSession().finally(() => setIsLoading(false));
    return unsubscribe;
  }, []);

  const base = dark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      background: t.bg,
      card: t.surface,
      border: t.border,
      text: t.text,
      primary: t.accent,
    },
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <StatusBar style={dark ? "light" : "dark"} />
      {isLoading ? (
        <Loading />
      ) : (
        <NavigationContainer theme={navTheme}>
          <Stack.Navigator
            screenOptions={{ headerShown: false, animation: "none" }}
          >
            {isAuthenticated ? (
              <>
                <Stack.Screen name="Main" component={MainTabs} />
                <Stack.Screen
                  name="CouponDetail"
                  component={CouponDetailScreen}
                />
                <Stack.Screen
                  name="ReviewReports"
                  component={ReviewReportsScreen}
                />
                <Stack.Screen name="Case" component={CaseScreen} />
                <Stack.Screen name="AdminCases" component={AdminCasesScreen} />
              </>
            ) : (
              <Stack.Screen name="Login" component={LoginScreen} />
            )}
          </Stack.Navigator>
        </NavigationContainer>
      )}
      <ToastHost />
    </View>
  );
};

export default App;
