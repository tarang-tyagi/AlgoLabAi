package com.algolab.auth;

import com.algolab.config.AppProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class MailService {
    private static final Logger log = LoggerFactory.getLogger(MailService.class);
    private final ObjectProvider<JavaMailSender> sender;
    private final AppProperties props;

    public MailService(ObjectProvider<JavaMailSender> sender, AppProperties props) {
        this.sender = sender;
        this.props = props;
    }

    public void sendPasswordReset(String to, String link) {
        if (!props.mail().enabled() || props.mail().from() == null || props.mail().from().isBlank()) {
            log.warn("Mail is not configured. A password reset was requested but no email was sent.");
            if (props.mail().logLinks()) {
                log.warn("DEV ONLY reset link: {}", link);
            }
            return;
        }
        JavaMailSender s = sender.getIfAvailable();
        if (s == null) {
            log.warn("No mail sender is available.");
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(props.mail().from());
        message.setTo(to);
        message.setSubject("Reset your AlgoLab AI password");
        message.setText("Use this link to choose a new password. It expires in one hour.\n\n" + link
                + "\n\nIf you did not ask for this, you can ignore this email.");
        try {
            s.send(message);
        } catch (RuntimeException e) {
            log.error("Password reset email could not be sent", e);
        }
    }
}
