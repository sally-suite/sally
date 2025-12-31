import React from 'react';
import type { EricPromoMessageProps } from './types';
import InviteEarn from 'chat-list/components/invite-earn'

export default function Ar({ email, lang, onUpgrade }: EricPromoMessageProps) {
    return (
        <>
            <p dir="rtl">
                مرحبًا <b>{email},</b>
            </p>
            <p dir="rtl">
                انتهت صلاحية نسختك الحالية. لا تفوت عروض الترقية محدودة الوقت — افتح المزيد من القوة والمزيد من النماذج والمزيد من
                الحرية 🎉!
            </p>
            <ul dir="rtl">
                <li>
                    <b>خطة Flex</b> — فقط <b>$10/سنة</b>. اربط نماذجك الخاصة واستمتع بالمرونة الكاملة مع الوصول الكامل لجميع الميزات
                    المتقدمة.
                </li>
                <li>
                    <b>خطة Lite</b> — فقط <b>$4/شهر (سنوي)</b>. الوصول إلى مجموعة واسعة من النماذج بأفضل قيمة مقابل المال.
                </li>
                <li>
                    <b>النسخة غير المتصلة بالإنترنت</b> — دفعة واحدة <b>$20/المستخدم</b>. شغلها بأمان على شبكتك الخاصة — مثالية
                    للفرق والشركات.
                </li>
            </ul>
            <p className="button-group" dir="rtl">
                <button className="upgrade-button" onClick={onUpgrade}>
                    قم بالترقية الآن
                </button>
                <button className="purchased-button" onClick={() => window.location.reload()}>
                    تم الشراء بالفعل
                </button>
                <InviteEarn trigger={(
                    <div className='invite-earn-trigger cursor-pointer my-2 underline underline-offset-2'>
                        🎁 دعوة الأصدقاء للحصول على أيام تجريبية مجانية
                    </div>
                )} />
            </p>
            <p dir="rtl">
                تواصل معنا في أي وقت:
            </p>
            <ul dir="rtl">
                <li>Whatsapp: <a target='_blank' rel="noreferrer" href="https://wa.me/8619066504137">https://wa.me/8619066504137</a>
                </li>
                <li>Discord: <a target='_blank' rel="noreferrer"
                    href="https://discord.gg/txPgpZmv36">https://discord.gg/txPgpZmv36</a></li>
                <li>Email: <a target='_blank' rel="noreferrer" href="mailto:sally-suite@hotmail.com">sally-suite@hotmail.com</a>
                </li>
            </ul>
        </>
    );
}
