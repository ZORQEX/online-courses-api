// Кто видит курс: опубликованный — все; снятый с публикации — администратор
// и студенты с действующей записью (они не должны терять оплаченное обучение).
export async function canViewCourse(db, course, viewer) {
  if (course.isPublished || viewer?.role === "admin") return true;
  if (!viewer) return false;

  const enrollment = await db.enrollment.findFirst({
    where: { userId: viewer.id, courseId: course.id, isActive: true },
    select: { id: true }
  });

  return enrollment !== null;
}
