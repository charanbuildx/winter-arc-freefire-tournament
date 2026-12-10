import { getCurrentProfile } from "@/lib/auth/guards";
import { getPublicSiteBundle } from "./public";

export async function getPageContext() {
  const [bundle, auth] = await Promise.all([
    getPublicSiteBundle(),
    getCurrentProfile(),
  ]);

  return {
    bundle,
    auth,
    userRole: auth?.profile.role ?? null,
    userEmail: auth?.profile.email ?? null,
  };
}
