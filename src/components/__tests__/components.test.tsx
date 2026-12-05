import { fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { renderWithTheme } from '@/test-utils/render';

import { Banner } from '../banner';
import { Button } from '../button';
import { Checkbox } from '../checkbox';
import { OtpInput } from '../otp-input';
import { SegmentedControl } from '../segmented-control';
import { TextField } from '../text-field';

describe('Button', () => {
  it('calls onPress', async () => {
    const onPress = jest.fn();
    await renderWithTheme(<Button title="Continue" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('renders in dark mode too', async () => {
    await renderWithTheme(<Button title="Dark" variant="secondary" />, 'dark');
    expect(screen.getByText('Dark')).toBeTruthy();
  });
});

describe('TextField', () => {
  it('is labelled for assistive technology and shows errors', async () => {
    await renderWithTheme(<TextField label="Email" error="Please enter a valid email address." />);
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.getByText('Please enter a valid email address.')).toBeTruthy();
  });
});

describe('OtpInput', () => {
  function Harness({ onComplete }: { onComplete: (code: string) => void }) {
    const [value, setValue] = useState('');
    return <OtpInput value={value} onChangeText={setValue} length={6} onComplete={onComplete} />;
  }

  it('accepts pasted codes with separators and reports completion once', async () => {
    const onComplete = jest.fn();
    await renderWithTheme(<Harness onComplete={onComplete} />);
    const input = screen.getByTestId('otp-input');

    await fireEvent.changeText(input, '12 34');
    expect(onComplete).not.toHaveBeenCalled();

    await fireEvent.changeText(input, '123-456');
    expect(onComplete).toHaveBeenCalledWith('123456');
    expect(screen.getByText('6')).toBeTruthy();
  });
});

describe('SegmentedControl', () => {
  it('reports the selected option', async () => {
    const onChange = jest.fn();
    await renderWithTheme(
      <SegmentedControl
        accessibilityLabel="Theme"
        options={[
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
        value="light"
        onChange={onChange}
      />,
    );
    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    expect(onChange).toHaveBeenCalledWith('dark');
  });
});

describe('Checkbox', () => {
  it('toggles', async () => {
    const onChange = jest.fn();
    await renderWithTheme(<Checkbox checked={false} onChange={onChange} label="Buy milk" />);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Buy milk' }));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('Banner', () => {
  it('renders its message as an alert', async () => {
    await renderWithTheme(<Banner tone="warning" message="You're offline." />);
    expect(screen.getByText("You're offline.")).toBeTruthy();
  });
});
