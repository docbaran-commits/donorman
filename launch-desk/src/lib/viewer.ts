import { headers } from "next/headers";
import { getIdentity, type VerifiedIdentity } from "../../cursor/identity";

export async function currentViewer(): Promise<VerifiedIdentity | null> {
  const identity = await getIdentity(await headers());
  return identity.verified ? identity : null;
}

export async function writerError(): Promise<string | null> {
  const viewer = await currentViewer();
  if (!viewer) return "Sign in to use the dashboard";
  if (viewer.stage === "preview") return "This preview cannot save changes";
  return null;
}
