const LOGIN_BUTTON = {
  text: 'Setting',
  desc: 'Set up connection to TestRail',
  action: 'showSettingDialog',
  registTest: 'Regist',
  registLink: '',
};
const BUTTONS = [
  {
    text: 'Open Tool',
    desc: 'Open TestRail Tool',
    action: 'showChatPanel',
  },
  {
    text: 'About',
    desc: '',
    action: 'showAboutDialog',
    style: CardService.TextButtonStyle.TEXT,
  },
];
/**
 * Callback for rendering the main card.
 * @return {CardService.Card} The card to show the user.
 */
function onHomepage(e) {
  return buildCard();
}

function buildCard() {
  var builder = CardService.newCardBuilder();
  // builder = buildLoginSection(builder);
  builder = buildButtonsSection(builder);
  return builder.build();
}

function buildLoginSection(builder) {
  return builder.addSection(
    CardService.newCardSection()
      .addWidget(
        CardService.newButtonSet().addButton(
          CardService.newTextButton()
            .setText(LOGIN_BUTTON.text)
            .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
            .setOnClickAction(
              CardService.newAction().setFunctionName(LOGIN_BUTTON.action)
            )
            .setDisabled(false)
        )
        // .addButton(CardService.newTextButton()
        //     .setText(LOGIN_BUTTON.registTest)
        //     .setOpenLink(CardService.newOpenLink()
        //         .setUrl(LOGIN_BUTTON.registLink)
        //         .setOpenAs(CardService.OpenAs.FULL_SIZE)
        //         .setOnClose(CardService.OnClose.RELOAD_ADD_ON))
        // )
      )
      .addWidget(CardService.newTextParagraph().setText(LOGIN_BUTTON.desc))
  );
}

function buildButtonsSection(builder) {
  BUTTONS.forEach((button) => {
    builder.addSection(buildButton(button));
  });
  return builder;
}

function buildButton({ text, desc, action, style }) {
  return CardService.newCardSection()
    .addWidget(
      CardService.newTextButton()
        .setText(text)
        .setTextButtonStyle(style || CardService.TextButtonStyle.FILLED)
        .setOnClickAction(CardService.newAction().setFunctionName(action))
    )
    .addWidget(CardService.newTextParagraph().setText(desc));
}
