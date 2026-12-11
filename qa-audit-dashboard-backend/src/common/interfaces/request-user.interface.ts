import { UserRole } from '../../generated/prisma/client';

export interface RequestUser {
  userId: string;
  email: string;
  role: UserRole;
  departmentId: string | null;
  fullName: string;
}
