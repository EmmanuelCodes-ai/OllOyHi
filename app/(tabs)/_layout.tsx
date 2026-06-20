import { Tabs } from 'expo-router';
import React from 'react';

export default function TabLayout() {
  return (
    <Tabs
      tabBar={() => null}
      screenOptions={{
        headerShown: false,
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: '' }}
      />
      <Tabs.Screen
        name="search"
        options={{ title: '' }}
      />
      <Tabs.Screen
        name="create"
        options={{ title: '' }}
      />
      <Tabs.Screen
        name="friend-requests"
        options={{ title: '' }}
      />
      <Tabs.Screen
        name="notifications"
        options={{ title: '' }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: '' }}
      />
      <Tabs.Screen
        name="leaderboard"
        options={{ title: '' }}
      />
    </Tabs>
  );
}
