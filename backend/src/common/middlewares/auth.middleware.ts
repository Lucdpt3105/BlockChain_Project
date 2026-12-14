import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { UserRole } from "@prisma/client";

import { jwtSecret as JWT_SECRET } from "../../config/security";
import { prisma } from "../../config/prisma";

export interface AuthenticatedUser {
  userId: string;
  walletAddress: string | null;
  role: UserRole;
  authVersion?: number;
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: "Bạn không có quyền thực hiện thao tác này." });
      return;
    }
    next();
  };
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export async function authMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized: Missing or invalid token format." });
    return;
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthenticatedUser;
    const user = await prisma.user.findUnique({ where: { id: decoded.userId }, select: { id: true, walletAddress: true, role: true, accountStatus: true, authVersion: true } });
    if (!user || user.accountStatus !== "ACTIVE" || (decoded.authVersion ?? 0) !== user.authVersion) { res.status(401).json({ error: "Phiên đăng nhập không còn hợp lệ." }); return; }
    req.user = { userId: user.id, walletAddress: user.walletAddress, role: user.role };
    next();
  } catch (error) {
    res.status(401).json({ error: "Unauthorized: Token expired or invalid signature." });
  }
}

