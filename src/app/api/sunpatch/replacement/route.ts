import { createSupabaseServerClient } from "../../../../lib/supabase-server";
import { FarmSaveError, sunpatchSaveGateway } from "../../../../lib/sunpatch-save-gateway";
import { handleSunpatchReplacement } from "../../../../lib/sunpatch-replacement-route";

export function POST(request: Request) {
  return handleSunpatchReplacement(request, async () => {
    const client = await createSupabaseServerClient();
    const { data, error } = await client.auth.getUser();
    if (error && error.status !== undefined && error.status >= 500) throw new FarmSaveError("temporary", error.code);
    if (!data.user) return null;
    return { account: data.user.id, gateway: sunpatchSaveGateway(client, data.user.id) };
  });
}
