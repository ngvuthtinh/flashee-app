import { AppError } from '../errors/AppError';
import { userRepository } from '../repository/User';
import { sessionService } from './session';

export const adminUserService = {
    async ban(userId: string) {
        const user = await userRepository.findById(userId);
        if (!user) throw AppError.notFound('User not found');
        if (user.role === 'ADMIN') throw AppError.forbidden('Admins cannot be banned');

        const banned = await userRepository.ban(userId);
        await sessionService.revokeAllByUser(userId);
        return banned!;
    },

    async unban(userId: string) {
        if (!(await userRepository.unban(userId))) throw AppError.notFound('User not found');
    },
};