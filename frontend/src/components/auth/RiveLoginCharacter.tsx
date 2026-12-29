import React, { useEffect } from 'react';
import {
  useRive,
  useStateMachineInput,
  Layout,
  Fit,
  Alignment,
} from '@rive-app/react-canvas';

const STATE_MACHINE_NAME = 'LoginState';

export interface RiveLoginCharacterProps {
  /** True while user is focusing/typing in the Name/ID input */
  isChecking: boolean;
  /** True while user is focusing the masked mobile number field (raises hands over eyes) */
  isHandsUp: boolean;
  /** Horizontal look value from 0 (left) to 100 (right) tracking typed text */
  lookValue: number;
  /** Increment to fire the success animation trigger */
  successTriggerKey: number;
  /** Increment to fire the fail animation trigger */
  failTriggerKey: number;
  className?: string;
}

export const RiveLoginCharacter: React.FC<RiveLoginCharacterProps> = ({
  isChecking,
  isHandsUp,
  lookValue,
  successTriggerKey,
  failTriggerKey,
  className = '',
}) => {
  const { rive, RiveComponent } = useRive({
    src: '/animations/login-character.riv',
    stateMachines: STATE_MACHINE_NAME,
    autoplay: true,
    layout: new Layout({
      fit: Fit.Cover,
      alignment: Alignment.TopCenter,
    }),
  });

  const checkInput = useStateMachineInput(rive, STATE_MACHINE_NAME, 'Check');
  const lookInput = useStateMachineInput(rive, STATE_MACHINE_NAME, 'Look');
  const handsUpInput = useStateMachineInput(rive, STATE_MACHINE_NAME, 'hands_up');
  const successInput = useStateMachineInput(rive, STATE_MACHINE_NAME, 'success');
  const failInput = useStateMachineInput(rive, STATE_MACHINE_NAME, 'fail');

  useEffect(() => {
    if (checkInput) {
      checkInput.value = isChecking;
    }
  }, [checkInput, isChecking]);

  useEffect(() => {
    if (handsUpInput) {
      handsUpInput.value = isHandsUp;
    }
  }, [handsUpInput, isHandsUp]);

  useEffect(() => {
    if (lookInput) {
      lookInput.value = Math.max(0, Math.min(100, lookValue));
    }
  }, [lookInput, lookValue]);

  useEffect(() => {
    if (successTriggerKey > 0 && successInput) {
      successInput.fire();
    }
  }, [successTriggerKey, successInput]);

  useEffect(() => {
    if (failTriggerKey > 0 && failInput) {
      failInput.fire();
    }
  }, [failTriggerKey, failInput]);

  return (
    <div
      className={className}
      aria-label="Interactive login character reacting to your input"
      role="img"
    >
      <RiveComponent className="w-full h-full block" />
    </div>
  );
};
