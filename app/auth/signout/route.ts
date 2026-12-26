import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  // signing out of a demo ends it: its organization and temporary account are deleted (D115)
  const { data } = await supabase.auth.getUser();
  if (data.user?.is_anonymous) await supabase.rpc("end_demo");
  // this device only: signing out on a laptop leaves the phone signed in (D126)
  await supabase.auth.signOut({ scope: "local" });
  return NextResponse.redirect(new URL("/login", request.nextUrl.origin), { status: 303 });
}
