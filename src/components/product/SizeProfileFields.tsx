import { Input } from '../ui';
import { positiveNumber, type SizeProfile } from '../../utils/sizeGuide';

export default function SizeProfileFields({ profile, onChange }: {
  profile: SizeProfile;
  onChange: (profile: SizeProfile) => void;
}) {
  return <div className="grid gap-3 sm:grid-cols-2">
    <Input label="Chiều cao (cm)" inputMode="decimal" placeholder="Ví dụ 172" maxLength={8}
      value={profile.height} onChange={event => onChange({ ...profile, height: event.target.value })}
      error={profile.height && !positiveNumber(profile.height) ? 'Nhập chiều cao lớn hơn 0.' : undefined} />
    <Input label="Cân nặng (kg)" inputMode="decimal" placeholder="Ví dụ 65" maxLength={8}
      value={profile.weight} onChange={event => onChange({ ...profile, weight: event.target.value })}
      error={profile.weight && !positiveNumber(profile.weight) ? 'Nhập cân nặng lớn hơn 0.' : undefined} />
  </div>;
}
