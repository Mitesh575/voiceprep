import { NextResponse, connection } from "next/server";

export async function GET() {
  await connection();
  return NextResponse.json({
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    wisprConfigured: Boolean(process.env.WISPR_API_KEY?.trim()),
    sarvamConfigured: Boolean(process.env.SARVAM_API_KEY?.trim()),
  });
}
