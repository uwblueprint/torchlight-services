import type { User } from "@/lib/api/types";

// The fixture-backed development preview has one administrator. Shared with the fixture
// transport so audit events and the session always describe the same account. With mocks off,
// getAdminSession() reads the AUTH-01 cookie and resolves the session from the backend instead.
export const DEMO_ADMIN: User = {
  id: "00000000-0000-4000-8000-000000000100",
  display_name: "Demo Admin",
  email: "admin@torchlight.example",
  role: "admin",
  status: "active",
};
