async function main(slideApi, log) {
    const overview = await slideApi.get_slides_overview();

    // 获取第4页详情
    const slide4 = overview.slides.find(s => s.num === 4);
    if (slide4) {
        const detail = await slideApi.get_slide_detail(slide4.slideId);
        log('Slide 4 shapes:', JSON.stringify(detail.shapes));
        return detail;
    }
    return { error: 'Slide 4 not found' };
}



export { main };