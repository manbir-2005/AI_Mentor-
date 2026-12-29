/** Same slug rule as the API (onboarding.service roleSlug): "Backend Development" -> "backend-development". */
export const roleSlug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** The API saves the role by name and reads it back as a slug; the form selects by role id. */
export function roleIdForSlug(roles: Array<{ roleId: string; roleName: string }>, saved: string): string | undefined {
  return roles.find((role) => roleSlug(role.roleName) === roleSlug(saved))?.roleId;
}
