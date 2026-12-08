import React from "react";
import { useSession } from "../session";
import { Shell } from "../Shell";
import { Account } from "../AccountScreen";
export default function AccountRoute() {
  const session = useSession();
  return (
    <Shell>
      <Account key={session.client.draftScope?.()} {...session} />
    </Shell>
  );
}
