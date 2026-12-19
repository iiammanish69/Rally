package in.orbitat.rally;

import android.content.Intent;
import android.net.Uri;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** The browser owns navigation, cookies and OAuth. Only the RALLY root may launch this activity. */
public final class RallyActivity extends LauncherActivity {
    @Override
    protected Uri getLaunchingUrl() {
        Intent intent = getIntent();
        Uri uri = intent.getData();
        if (Intent.ACTION_VIEW.equals(intent.getAction()) && uri != null
                && "https".equals(uri.getScheme())
                && "rally.orbitat.in".equals(uri.getEncodedAuthority())
                && "/".equals(uri.getEncodedPath())) {
            return uri; // Preserve hash routes, invitations and auth callbacks without logging them.
        }
        return Uri.parse("https://rally.orbitat.in/");
    }
}
