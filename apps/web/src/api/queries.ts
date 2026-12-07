import { useQuery } from "@tanstack/react-query";
import type { DashboardView, LearningSummary, Role, SiteReview, SiteStats } from "@ai-mentor/shared";
import { apiFetch } from "./client";

export interface RoleWithSkills extends Role {
  skills: Array<{
    skillKey: string;
    targetLevel: number;
    importance: number;
    stage: number;
    prerequisites: string[];
  }>;
}

export function useSiteStats() {
  return useQuery({
    queryKey: ["site-stats"],
    queryFn: () => apiFetch<SiteStats>("/site/stats"),
    staleTime: 60_000,
  });
}

export function useReviews() {
  return useQuery({
    queryKey: ["site-reviews"],
    queryFn: () => apiFetch<{ reviews: SiteReview[] }>("/site/reviews"),
    staleTime: 60_000,
  });
}

export function useLearningSummary() {
  return useQuery({
    queryKey: ["learning-summary"],
    queryFn: () => apiFetch<LearningSummary>("/learning/summary"),
  });
}

export interface QuizAttempt {
  quizId: string; skill: string; score: number; questionCount: number;
  passed: boolean; mode: string; submittedAt: string;
}

export function useQuizHistory() {
  return useQuery({
    queryKey: ["quiz-history"],
    queryFn: () => apiFetch<{ attempts: QuizAttempt[] }>("/learning/history"),
  });
}

export interface ResourceItem {
  id: string; skillKey: string; skillName: string; title: string;
  type: "outline" | "lesson"; createdAt: string;
}

export function useResources() {
  return useQuery({
    queryKey: ["resources"],
    queryFn: () => apiFetch<{ outlines: ResourceItem[]; lessons: ResourceItem[] }>("/learning/resources"),
  });
}

export function useRoles() {
  return useQuery({
    queryKey: ["roles"],
    queryFn: () => apiFetch<{ roles: RoleWithSkills[] }>("/roles"),
  });
}

/** No path id: the newest path, or the Foundation view (FR-B17–B20). */
export function useDashboard(pathId?: string) {
  return useQuery({
    queryKey: ["dashboard", pathId ?? "current"],
    queryFn: () => apiFetch<DashboardView>(pathId ? `/path/${pathId}` : "/learning/dashboard"),
  });
}
