export type ViewerInfo = {
  name: string;
  isAdmin: boolean;
};

export type SessionInfo = {
  ready: boolean;
  unlocked: boolean;
  isAdmin: boolean;
};

export type DashboardPayload = {
  viewer: ViewerInfo;
  challenge: {
    name: string;
    startLabel: string;
    endLabel: string;
    nextWeighInLabel: string;
    nextWeighInName: string;
    cutoffLabel: string;
    complete: boolean;
    weeks: Array<{ week: number; label: string; shortLabel: string; displayDate: string }>;
  };
  pot: {
    totalDisplay: string;
    paidParticipants: number;
    entryFeeDisplay: string;
    weeklyPrizeDisplay: string;
    weeklyPrizeCount: number;
    grandPrizeDisplay: string;
  };
  leaderboard: Array<{
    rank: number;
    name: string;
    weeks: Array<{ week: number; percent: number | null; display: string; qualified: boolean; dateLabel: string }>;
    totalPercent: number | null;
    totalDisplay: string;
  }>;
  drawings: Array<{
    week: number;
    label: string;
    dateLabel: string;
    prizeDisplay: string;
    winnerName: string | null;
    qualifiedNames: string[];
  }>;
  overall: {
    prizeDisplay: string;
    winnerNames: string[];
    ready: boolean;
  };
  rules: string[];
};

export type AdminParticipant = {
  id: string;
  name: string;
  feePaid: boolean;
  weeks: Array<{
    week: number;
    weight: number | null;
    onTime: boolean;
    weeklyPercent: number | null;
    weeklyDisplay: string;
  }>;
  totalPercent: number | null;
  totalDisplay: string;
};

export type AdminState = {
  entryFeeCents: number;
  entryFeeDollars: number;
  weighInRefs: string;
  startDate: string;
  cutoffTime: string;
  weekDateOverrides: Partial<Record<string, string>>;
  participants: AdminParticipant[];
  drawings: Array<{
    week: 1 | 2 | 3 | 4;
    winnerParticipantId: string | null;
    winnerName: string;
    drawnAt: string;
  }>;
  dashboard: DashboardPayload;
};

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
    credentials: "same-origin",
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    if (response.status >= 500) {
      throw new Error(data.error || "There was a server error.");
    }
    throw new Error(data.error || "Request failed.");
  }
  return data;
}
