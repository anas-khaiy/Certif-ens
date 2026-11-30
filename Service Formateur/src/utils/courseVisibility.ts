import type { Course } from '../types';

/** Retire du cours les éléments masqués par le formateur (quiz de leçon invisibles, quiz supervisés désactivés). */
export function sanitizeCourse<T extends Course>(course: T): T {
    if (!course) return course;
    const c: any = { ...course };
    c.sections = (c.sections || []).map((sec: any) => ({
        ...sec,
        subSections: (sec.subSections || []).map((ss: any) =>
            ss?.quiz && ss.quiz.settings?.visible === false ? { ...ss, quiz: null } : ss),
    }));
    if (c.courseQuizzes) c.courseQuizzes = c.courseQuizzes.filter((q: any) => q.active !== false && q.settings?.visible !== false);
    return c as T;
}
