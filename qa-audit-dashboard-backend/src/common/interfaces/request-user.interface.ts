import { UserRole } from '../../generated/prisma/client';

export interface RequestUser {
  userId: string;
  email: string;
  role: UserRole;
  campusId: string | null;
  departmentId: string | null;
  fullName: string;
}
