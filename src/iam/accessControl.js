// Cross-cutting Identity & Access Management (Microsoft Entra ID SSO + MFA, SharePoint permissions, Power BI RLS).
import { store, USERS, COURSES } from '../data/dataStore.js';

export const authService = {
  /** Mock of the Entra ID SSO + MFA hand-off. The prototype never asks for a password. */
  signIn(persona) {
    const user = persona === 'lecturer' ? USERS.lecturer : USERS.admin;
    store.update((s) => { s.session = { user, persona, signedInAt: Date.now() }; });
    store.log('Sign-in', user.email, 'Entra ID SSO with MFA (number matching)', user.name);
    store.emit();
  },
  signOut() {
    store.update((s) => { s.session = null; });
  },
};

/** Row-level security: lecturers only see courses assigned to them (NFR-06). */
export function authorisedCourses(user) {
  if (!user) return [];
  if (user.role === 'admin') return COURSES;
  return COURSES.filter((c) => user.assignedCourseIds.includes(c.id));
}

export function canViewCourse(user, courseId) {
  return authorisedCourses(user).some((c) => c.id === courseId);
}

/** SharePoint library permission check used by UC-01 (AF-01.2). */
export function hasUploadPermission(user) {
  return user?.role === 'admin' && user.canUpload !== false;
}

export function canChangeRiskCriteria(user) {
  return user?.role === 'admin';
}
