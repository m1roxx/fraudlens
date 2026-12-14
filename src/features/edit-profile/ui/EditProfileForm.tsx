import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';

import { useUpdateMeMutation } from '@/entities/session';
import { getErrorMessage, type User } from '@/shared/api';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

const schema = z.object({
  name: z.string().trim().min(1),
  organization: z.string().trim(),
});

type ProfileValues = z.infer<typeof schema>;

export function EditProfileForm({ user }: { user: User }) {
  const { t } = useTranslation();
  const [updateMe, { isLoading }] = useUpdateMeMutation();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfileValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: user.name, organization: user.organization },
  });

  const onSubmit = handleSubmit(async (values) => {
    const result = await updateMe(values);
    if (result.error) {
      toast.error(getErrorMessage(result.error, t('common.networkError')));
      return;
    }
    reset(values);
    toast.success(t('profile.saved'));
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-4">
      <div className="grid gap-2">
        <Label htmlFor="profile-email">{t('auth.email')}</Label>
        <Input id="profile-email" value={user.email} disabled readOnly />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="profile-name">{t('profile.name')}</Label>
        <Input id="profile-name" aria-invalid={!!errors.name} {...register('name')} />
        {errors.name && <p className="text-sm text-destructive">{t('profile.nameRequired')}</p>}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="profile-organization">{t('profile.organization')}</Label>
        <Input id="profile-organization" {...register('organization')} />
      </div>
      <Button type="submit" className="justify-self-start" disabled={!isDirty || isLoading}>
        {isLoading ? t('common.saving') : t('common.save')}
      </Button>
    </form>
  );
}
