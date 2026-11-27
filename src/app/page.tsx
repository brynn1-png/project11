import { redirect } from "next/navigation";
import { InventoryApp } from "@/components/inventory-app";
import { InventoryProvider } from "@/components/inventory-provider";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getManilaGreeting } from "@/lib/greeting";
import { getInventorySnapshot } from "@/lib/inventory-data";

export default async function Home() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const inventory = await getInventorySnapshot(user.role);

  return (
    <InventoryProvider products={inventory.products} transactions={inventory.transactions} serverAvailable={!inventory.error} cacheScope={`${user.id}:${user.role}`}>
      <InventoryApp currentUser={user} users={inventory.users} dataError={inventory.error} usersError={inventory.usersError} greeting={getManilaGreeting(new Date())} />
    </InventoryProvider>
  );
}
