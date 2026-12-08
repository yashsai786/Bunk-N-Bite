/**
 * Role-based URL routing helpers for Bunk N Bite.
 * Maps each user role's active tab to a clean URL path and parses
 * incoming paths back to the corresponding tab.
 */
import type { Role } from "./types";

const ROLE_TAB_TO_PATH: Record<Role, Record<string, string>> = {
  visitor: {
    Menu: "/visitor/menu",
    Cart: "/visitor/cart",
    Checkout: "/visitor/checkout",
    Confirmation: "/visitor/confirmation",
    Tracking: "/visitor/orders",
  },
  student: {
    Home: "/student/menu",
    Orders: "/student/orders",
    Checkout: "/student/checkout",
    Confirmation: "/student/confirmation",
    Tracking: "/student/tracking",
    Settings: "/student/profile",
  },
  canteen: {
    Overview: "/canteen/dashboard",
    Orders: "/canteen/orders",
    Menu: "/canteen/menu",
    Categories: "/canteen/categories",
    Analytics: "/canteen/analytics",
    Settings: "/canteen/settings",
  },
  university: {
    Overview: "/campus-admin/dashboard",
    Canteens: "/campus-admin/canteens",
    Orders: "/campus-admin/orders",
    Students: "/campus-admin/students",
    Analytics: "/campus-admin/analytics",
    Settings: "/campus-admin/settings",
  },
  owner: {
    Overview: "/university-admin/dashboard",
    Universities: "/university-admin/campuses",
    Requests: "/university-admin/requests",
    Analytics: "/university-admin/analytics",
    Settings: "/university-admin/settings",
  },
};

export function getDefaultTabForRole(role: Role): string {
  if (role === "student") return "Home";
  if (role === "visitor") return "Menu";
  return "Overview";
}

export function getPathForTab(role: Role, tab: string, orderId?: string | null): string {
  const map = ROLE_TAB_TO_PATH[role];
  if (tab === "Tracking" && orderId && (role === "visitor" || role === "student")) {
    const cleanOrderId = orderId.replace(/^#/, "");
    return role === "visitor" ? `/visitor/orders/${encodeURIComponent(cleanOrderId)}` : `/student/orders/${encodeURIComponent(cleanOrderId)}`;
  }
  return map[tab] || map[getDefaultTabForRole(role)] || "/";
}

export function parsePathToTab(
  pathname: string,
  role: Role
): { tab: string; orderId?: string } {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  if (normalized === "/" || normalized === "/login") {
    return { tab: getDefaultTabForRole(role) };
  }

  // Deep link for order tracking: /visitor/orders/:orderId or /student/orders/:orderId
  const orderMatch = normalized.match(/^\/(?:visitor|student)\/orders\/([^/]+)$/);
  if (orderMatch && orderMatch[1]) {
    const rawId = decodeURIComponent(orderMatch[1]);
    return {
      tab: "Tracking",
      orderId: rawId.startsWith("#") ? rawId : `#${rawId}`,
    };
  }

  const map = ROLE_TAB_TO_PATH[role];
  for (const [tabName, path] of Object.entries(map)) {
    if (path === normalized) {
      return { tab: tabName };
    }
  }

  // Fallback to default tab for role
  return { tab: getDefaultTabForRole(role) };
}
