/* eslint-disable react/display-name */
import React, {
  useState,
  useRef,
  useImperativeHandle,
  useCallback,
  useEffect,
} from 'react';
import clsx from 'clsx';
import { Flex } from '@chatui/core/lib/components/Flex';
import { toast } from '@chatui/core/lib/components/Toast';
import { LiveAudioVisualizer } from 'react-audio-visualize';

import { Action } from './Action';
import { Mic } from 'lucide-react';

let ts = 0;

export interface RecorderHandle {
  stop: () => void;
}

let finalTranscript = '';

export interface RecorderProps {
  canRecord?: boolean;
  volume?: number;
  onStart?: () => void;
  onEnd?: (data: { data: Blob; duration: number }) => void;
  onCancel?: () => void;
  onOutput?: (data: string) => void;
  ref?: React.MutableRefObject<RecorderHandle>;
}

export const Recorder = React.forwardRef<RecorderHandle, RecorderProps>(
  (props) => {
    const { onStart, onEnd, onCancel, onOutput, ref } = props;
    const [status, setStatus] = useState<'inited' | 'recording' | 'cancel'>(
      'inited'
    );
    const [mediaRecorder, setMediaRecorder] = useState(null);
    const btnRef = useRef<HTMLDivElement>(null);
    const [recognizing, setRecognizing] = useState(false);
    const recognizer = useRef(null);
    const doEnd = useCallback(
      (data: Blob) => {
        const duration = Date.now() - ts;

        if (onEnd && duration > 1000) {
          onEnd({ duration, data });
        } else {
          toast.show('Your recording is too short.', 'error');
        }
      },
      [onEnd]
    );

    useImperativeHandle(ref, () => ({
      stop() {
        setStatus('inited');
        doEnd(null);
        ts = 0;
      },
    }));

    const initRecognizer = () => {
      const recognition = new window.webkitSpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onstart = function () {
        setRecognizing(true);
      };

      recognition.onerror = function (event: Error) {
        console.error(event);
      };

      recognition.onend = function () {
        console.log('onend');
        finalTranscript = '';
        setRecognizing(false);
      };

      recognition.onresult = function (event: any) {
        let interimTranscript = '';
        if (typeof event.results == 'undefined') {
          recognition.onend = null;
          recognition.stop();
          return;
        }
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }
        onOutput?.(finalTranscript || interimTranscript);
      };
      recognizer.current = recognition;
    };

    // const wrapper = btnRef.current!;
    const onRecorderStart = async () => {
      const audioChunks: any[] = [];
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      const mediaRecorder = new MediaRecorder(stream);
      setMediaRecorder(mediaRecorder);
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunks.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        if (audioChunks.length > 0) {
          //   transToText(audioChunks);
          const audioBlob = new Blob(audioChunks, { type: 'audio/wav' });
          doEnd(audioBlob);
        }
      };

      mediaRecorder.start();
    };

    const handleTouchStart: React.MouseEventHandler<HTMLButtonElement> = (
      e
    ) => {
      if (e.cancelable) {
        e.preventDefault();
      }
      // const touch0 = e.clientY
      //   startY = e.clientY;
      ts = Date.now();
      setStatus('recording');
      onRecorderStart();

      if (recognizing) {
        recognizer.current.stop();
        setRecognizing(false);
        return;
      }
      finalTranscript = '';
      recognizer.current.lang = 'zh-CN'//navigator.language;
      recognizer.current.start();

      if (onStart) {
        onStart();
      }
    };

    const handleMouseLeave: React.MouseEventHandler<HTMLButtonElement> = () => {
      if (status === 'recording') {
        setStatus('cancel');
      }
    };

    const handleTouchEnd: React.MouseEventHandler<HTMLButtonElement> = () => {
      if (status == 'recording') {
        if (mediaRecorder) {
          mediaRecorder.stop();
        }

        recognizer.current.stop();
        setMediaRecorder(null);
      } else if (onCancel) {
        onCancel();
      }
      setStatus('inited');
    };

    useEffect(() => {
      initRecognizer();
    }, []);
    // const wavesStyle = { transform: `scale(${(volume || 1) / 100 + 1})` };
    return (
      <>
        <Action
          className="Composer-inputTypeBtn"
          data-icon="mic"
          icon="mic"
          title="press and talk"
          onMouseLeave={handleMouseLeave}
          onMouseDown={handleTouchStart}
          //   onMouseEnter={handleMouseEnter}
          onMouseUp={handleTouchEnd}
          aria-label="speech to text"
          style={{
            color: status === 'recording' ? 'var(--brand-1)' : '',
          }}
        />
        {status === 'recording' && (
          <div className={clsx('Recorder')} ref={btnRef}>
            <Flex
              className="RecorderToast h-10 w-32 shadow rounded-full"
              direction="column"
              center
            >
              {mediaRecorder && (
                <LiveAudioVisualizer
                  mediaRecorder={mediaRecorder}
                  width={100}
                  height={30}
                  barColor="#4da953"
                  barWidth={5}
                />
              )}
            </Flex>
          </div>
        )}
      </>
    );
  }
);
