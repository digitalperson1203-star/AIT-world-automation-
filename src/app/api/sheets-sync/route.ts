import { NextResponse } from 'next/server';
import { getSheetsSyncStatus, syncTicketToGoogleSheets } from '@/lib/sheets-service';

export async function GET() {
  try {
    const status = await getSheetsSyncStatus();
    return NextResponse.json({ success: true, ...status });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { ticketId } = await request.json();
    if (!ticketId) {
      return NextResponse.json({ success: false, message: 'ticketId is required' }, { status: 400 });
    }
    const result = await syncTicketToGoogleSheets(ticketId);
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
