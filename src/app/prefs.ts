import { createContext, useContext } from 'react'

/** Global UI prefs. Only one so far: whether to show Cornell course tags. */
export const CourseTagsCtx = createContext<readonly [boolean, (v: boolean) => void]>([false, () => {}])
export const useCourseTags = () => useContext(CourseTagsCtx)
