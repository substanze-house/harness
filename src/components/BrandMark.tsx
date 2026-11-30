import type { SVGProps } from 'react';
export type RobotMood = 'idle' | 'curious' | 'thinking' | 'speaking' | 'happy' | 'surprised' | 'confused';
type BrandMarkProps = SVGProps<SVGSVGElement> & { mood?: RobotMood; animated?: boolean };

/** Shared vector logo; animation is opt-in for chat, static elsewhere. */
export function BrandMark({ mood = 'idle', animated = false, className = '', ...props }: BrandMarkProps) {
 return <svg width="28" height="28" viewBox="0 0 104 80" aria-hidden="true" className={`robot-mark ${className}`} data-mood={mood} data-animated={animated} {...props}>
  <g className="robot-frame">
   <g fill="#32d7ef"><rect x="11" y="27" width="82" height="48" rx="20"/><rect x="3" y="36" width="98" height="15" rx="7"/><circle cx="32" cy="31" r="24"/><circle cx="72" cy="28" r="27"/></g>
   <g className="robot-eye robot-eye-left"><ellipse cx="32" cy="31" rx="18" ry="19" fill="#edfaff"/><g className="robot-pupil"><ellipse cx="36" cy="31" rx="9" ry="10" fill="#050d17"/><circle cx="39" cy="27" r="3" fill="#edfaff"/></g></g>
   <g className="robot-eye robot-eye-right"><ellipse cx="72" cy="29" rx="19" ry="20" fill="#edfaff"/><g className="robot-pupil"><ellipse cx="69" cy="29" rx="9" ry="10" fill="#050d17"/><circle cx="72" cy="25" r="3" fill="#edfaff"/></g></g>
   <g className="robot-happy-eyes" fill="none" stroke="#050d17" strokeWidth="3" strokeLinecap="round"><path d="M23 32Q32 20 41 32M63 30Q72 18 81 30"/></g>
   <path className="robot-brow" d="M63 13Q72 9 81 13" fill="none" stroke="#050d17" strokeWidth="3" strokeLinecap="round"/>
   <path className="robot-smile" d="M45 60Q52 66 60 60" fill="none" stroke="#050d17" strokeWidth="3" strokeLinecap="round"/>
   <ellipse className="robot-mouth-open" cx="52" cy="62" rx="4" ry="5" fill="#050d17"/>
   <path className="robot-frown" d="M46 64Q52 57 58 63" fill="none" stroke="#050d17" strokeWidth="3" strokeLinecap="round"/>
  </g>
 </svg>;
}
