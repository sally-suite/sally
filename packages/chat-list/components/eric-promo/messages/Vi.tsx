import React from 'react';
import type { EricPromoMessageProps } from './types';
import InviteEarn from 'chat-list/components/invite-earn'

export default function Vi({ email, lang, onUpgrade }: EricPromoMessageProps) {
    return (
        <>
            <p>
                Xin chào <b>{email},</b>
            </p>
            <p>
                Phiên bản hiện tại của bạn đã hết hạn. Đừng bỏ lỡ các ưu đãi nâng cấp trong thời gian giới hạn — mở khóa nhiều sức
                mạnh hơn, nhiều mô hình hơn và nhiều tự do hơn 🎉!
            </p>
            <ul>
                <li>
                    <b>Gói Flex</b> — Chỉ <b>$10/năm</b>. Kết nối các mô hình của riêng bạn và tận hưởng toàn bộ tính năng nâng cao
                    với sự linh hoạt tuyệt đối.
                </li>
                <li>
                    <b>Gói Lite</b> — Chỉ <b>$4/tháng (hàng năm)</b>. Truy cập vào nhiều mô hình và nhận giá trị tốt nhất.
                </li>
                <li>
                    <b>Phiên bản Offline</b> — Thanh toán một lần <b>$20/người dùng</b>. Chạy an toàn trên mạng của bạn — lý tưởng
                    cho nhóm và doanh nghiệp.
                </li>
            </ul>
            <p className="button-group">
                <button className="upgrade-button" onClick={onUpgrade}>
                    Nâng cấp ngay
                </button>
                <button className="purchased-button" onClick={() => window.location.reload()}>
                    Đã mua
                </button>
                <InviteEarn trigger={(
                    <div className='invite-earn-trigger cursor-pointer my-2 underline underline-offset-2'>
                        🎁 Mời bạn bè để nhận ngày dùng thử miễn phí
                    </div>
                )} />
            </p>
            <p>
                Liên hệ với chúng tôi bất cứ lúc nào:
            </p>
            <ul>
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
