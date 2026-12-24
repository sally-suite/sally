import { isIOS, isSafariOrIOS11, getIOSMajorVersion } from './ua';

const iOS = isIOS();

function testScrollType() {
  if (iOS) {
    if (isSafariOrIOS11()) {
      return 0;
    }

    const major = getIOSMajorVersion();
    if (major < 13) {
      return 1;
    }
  }
  return 2;
}

export default function riseInput(input: Element, wrap?: Element | null) {
  const scrollType = testScrollType();
  let scrollTimer: ReturnType<typeof setTimeout>;
  const target = wrap || input;

  const scrollIntoView = () => {
    if (scrollType === 0) return;
    if (scrollType === 1) {
      document.body.scrollTop = document.body.scrollHeight;
    } else {
      target.scrollIntoView(false);
    }
  };

  input.addEventListener('focus', () => {
    setTimeout(scrollIntoView, 300);
    scrollTimer = setTimeout(scrollIntoView, 1000);
  });

  input.addEventListener('blur', () => {
    clearTimeout(scrollTimer);

    if (scrollType && iOS) {
      setTimeout(() => {
        document.body.scrollIntoView();
      });
    }
  });
}