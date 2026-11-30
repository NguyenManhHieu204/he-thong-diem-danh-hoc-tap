import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const REQUIRED_STUDY_MINUTES = 0; // Tạm thời vô hiệu hóa yêu cầu 10 phút học tập

interface StudyState {
  watchedSeconds: Record<string, number>;
  completedLectures: string[];

  // Hành động
  updateWatchedSeconds: (lectureId: string, seconds: number) => void;
  markCompleted: (lectureId: string) => void;
  syncWithServer: (data: {
    total_watched_seconds: number;
    progress_by_lecture: Record<string, number>;
    completed_lectures: string[];
  }) => void;
  getTotalWatchedSeconds: () => number;
  getTotalWatchedMinutes: () => number;
  canTakeExam: () => boolean;
  addBonusMinutesForTest: (minutes: number) => void;
}

export const useStudyStore = create<StudyState>()(
  persist(
    (set, get) => ({
      watchedSeconds: {},
      completedLectures: [],

      updateWatchedSeconds: (lectureId: string, seconds: number) => {
        set((state) => {
          const current = state.watchedSeconds[lectureId] || 0;
          if (seconds > current) {
            return {
              watchedSeconds: {
                ...state.watchedSeconds,
                [lectureId]: Math.floor(seconds),
              },
            };
          }
          return state;
        });
      },

      markCompleted: (lectureId: string) => {
        set((state) => {
          if (!state.completedLectures.includes(lectureId)) {
            return {
              completedLectures: [...state.completedLectures, lectureId],
            };
          }
          return state;
        });
      },

      syncWithServer: (data) => {
        set((state) => ({
          watchedSeconds: {
            ...state.watchedSeconds,
            ...data.progress_by_lecture
          },
          completedLectures: Array.from(new Set([
            ...state.completedLectures,
            ...data.completed_lectures
          ]))
        }));
      },

      getTotalWatchedSeconds: () => {
        const watched = get().watchedSeconds;
        return Object.values(watched).reduce((sum, s) => sum + s, 0);
      },

      getTotalWatchedMinutes: () => {
        const totalSecs = get().getTotalWatchedSeconds();
        return Math.floor(totalSecs / 60);
      },

      canTakeExam: () => {
        return get().getTotalWatchedMinutes() >= REQUIRED_STUDY_MINUTES;
      },

      addBonusMinutesForTest: (minutes: number) => {
        set((state) => {
          const current = state.watchedSeconds['bai-giang-01'] || 0;
          return {
            watchedSeconds: {
              ...state.watchedSeconds,
              'bai-giang-01': current + minutes * 60,
            },
          };
        });
      },
    }),
    {
      name: 'party_study_progress_v2',
    }
  )
);
